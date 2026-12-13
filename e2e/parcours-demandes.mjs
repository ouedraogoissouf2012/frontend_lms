// #779 — la page « Demandes d'ouverture » au rendu, avec ses captures (clair et sombre, grand écran et téléphone).
//
// 1. Dépose deux demandes FICTIVES par l'API publique du serveur E2E (refusé si l'API n'est pas locale).
// 2. Se connecte en supradmin par l'écran, ouvre la page, et CONTRÔLE : le fil d'Ariane tiré des titres, aucune date
//    technique, aucun jargon, le refus dans une fenêtre de confirmation qui DIT le refus du serveur (motif trop court).
// 3. Capture trois états : la liste, la fenêtre de refus (avec l'erreur du serveur), l'encadré du lien après « Valider ».
//
// Joué aussi sur dev (workflow_dispatch, frontend_ref=dev) : les captures AVANT portent les mêmes noms, et les
// contrôles y rougissent (c'est la preuve du défaut).
//
// usage : parcours-demandes.mjs <api> <sortie>
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import {
  CHARGEURS, DEMANDES, MOTIF_TROP_COURT, STABILISATION_MS, THEMES,
  apiLocale, controlerLaCapture, controlerLeFil, controlerLeTexte, nomDeCapture, resumeMarkdown,
} from './demandes.mjs'

const [api, sortie] = process.argv.slice(2)
if (!api || !sortie) { console.error('usage : parcours-demandes.mjs <api> <sortie>'); process.exit(2) }
if (!apiLocale(api)) { console.error(`refusé : ${api} n'est pas l'API locale de la CI E2E`); process.exit(2) }
const BASE = 'http://127.0.0.1:4173'
mkdirSync(join(sortie, 'captures', 'demandes'), { recursive: true })

const controles = []
const captures = []
const prisesSousChargeur = []
const noter = (controle, defaut) => controles.push({ controle, verdict: defaut ? 'ROUGE' : 'VERT', defaut: defaut || null })

/** Dépose une demande par l'API publique ; un refus du serveur arrête le parcours (rien à mesurer sans elle). */
async function deposer(demande) {
  const reponse = await fetch(`${api}/school-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(demande),
  })
  if (reponse.status !== 201) throw new Error(`dépôt de « ${demande.nom_ecole} » : HTTP ${reponse.status}`)
}

/**
 * Attend que les chargeurs aient QUITTÉ la page (le voile de démarrage s'efface en fondu : il reste dans le DOM tant
 * que le fondu dure), puis une brève stabilisation. Un chargeur qui ne part pas n'arrête rien ici : la prise le relève.
 */
async function attendreSansChargeur(page) {
  for (const selecteur of CHARGEURS) {
    await page.locator(selecteur).first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
  }
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(STABILISATION_MS)
}

/** Les chargeurs encore visibles, relevés au moment de la prise. */
async function chargeursVisibles(page) {
  const visibles = []
  for (const selecteur of CHARGEURS) {
    if (await page.locator(selecteur).first().isVisible().catch(() => false)) visibles.push(selecteur)
  }
  return visibles
}

/** Les captures d'un état : chaque taille, chaque thème, sans recharger la page (l'état vit dans l'écran). */
async function capturer(page, etat) {
  for (const taille of TAILLES) {
    await page.setViewportSize({ width: taille.width, height: taille.height })
    for (const theme of THEMES) {
      await page.evaluate((valeur) => {
        document.documentElement.setAttribute('data-theme', valeur)
        document.documentElement.classList.toggle('dark', valeur === 'dark')
      }, theme.valeur)
      await attendreSansChargeur(page)
      const nom = nomDeCapture(etat, theme.nom, taille.nom)
      const defaut = controlerLaCapture(nom, await chargeursVisibles(page))
      await page.screenshot({ path: join(sortie, 'captures', nom), fullPage: true })
      captures.push(nom)
      if (defaut) prisesSousChargeur.push(defaut)
    }
  }
  await page.setViewportSize({ width: TAILLES[0].width, height: TAILLES[0].height })
}

const carte = (page, demande) => page.locator('article', { hasText: demande.nom_ecole })
const bouton = (racine, libelle) => racine.getByRole('button', { name: new RegExp(`^\\s*${libelle}\\s*$`) }).first()

async function parcourir(page) {
  await deposer(DEMANDES.A)
  await deposer(DEMANDES.B)

  const { connecte, alerte } = await connecter(page, BASE, process.env.E2E_SUPRADMIN_EMAIL, process.env.E2E_MOT_DE_PASSE)
  if (!connecte) throw new Error(`connexion du supradmin impossible : ${alerte || 'aucun message'}`)
  await page.setViewportSize({ width: TAILLES[0].width, height: TAILLES[0].height })
  await page.goto(`${BASE}/admin/school-requests`, { waitUntil: 'domcontentloaded' })
  await carte(page, DEMANDES.B).waitFor({ state: 'visible', timeout: 15000 })

  // L'écran se lit sans traduction.
  noter('fil d’Ariane tiré des titres', controlerLeFil(await page.locator('.breadcrumbs .breadcrumb-item > :not(.separator)').allInnerTexts()))
  noter('ni date technique ni jargon', controlerLeTexte(await page.locator('main, #app').first().innerText()).join(' ; '))
  await capturer(page, 'liste')

  // Le refus passe par une fenêtre ; un motif trop court y est DIT (le serveur répond 422).
  await bouton(carte(page, DEMANDES.A), 'Refuser').click()
  const fenetre = page.getByRole('dialog')
  const ouverte = await fenetre.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false)
  noter('« Refuser » ouvre une fenêtre de confirmation', ouverte ? null : 'aucune fenêtre : le refus part sans confirmation')
  if (ouverte) {
    await fenetre.locator('textarea').fill(MOTIF_TROP_COURT)
    await bouton(fenetre, 'Refuser la demande').click()
    const alerte422 = fenetre.locator('[role="alert"]')
    const dit = await alerte422.filter({ hasText: /\S/ }).waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)
    noter('un refus rejeté par le serveur est dit dans la fenêtre', dit ? null : 'aucun message dans la fenêtre')
  }
  await capturer(page, 'refus')
  if (ouverte) await bouton(fenetre, 'Annuler').click()

  // La validation : l'encadré du lien.
  await bouton(carte(page, DEMANDES.B), 'Valider').click()
  const lien = await bouton(page, 'Copier le lien').waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false)
  noter('la validation affiche l’encadré du lien', lien ? null : 'aucun lien d’activation affiché')
  await capturer(page, 'lien')
}

const navigateur = await chromium.launch()
const page = await (await navigateur.newContext()).newPage()
await parcourir(page).catch((e) => noter('parcours sans plantage', `erreur du parcours : ${String(e?.message ?? e).split('\n')[0].slice(0, 200)}`))
// Une capture voilée ne prouve rien : chacune a été prise sans chargeur visible, ou le parcours rougit.
noter('aucune capture prise sous un chargeur', captures.length ? prisesSousChargeur.join(' ; ') : 'aucune capture prise')
await navigateur.close()

writeFileSync(join(sortie, 'demandes.json'), JSON.stringify({ controles, captures }, null, 2))
writeFileSync(join(sortie, 'demandes.md'), resumeMarkdown(controles, captures))
const rouges = controles.filter((c) => c.verdict === 'ROUGE')
console.log(`#779 demandes d'ouverture : ${controles.length} contrôles, ${rouges.length} ROUGE, ${captures.length} captures`)
for (const r of rouges) console.log(`  ROUGE ${r.controle} : ${r.defaut}`)
process.exit(rouges.length ? 1 : 0)

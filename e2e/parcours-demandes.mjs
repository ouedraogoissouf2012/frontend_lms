// #779 et #780 — la page « Demandes d'ouverture » au rendu, avec ses captures (clair et sombre, grand écran et
// téléphone).
//
// 1. Dépose deux demandes FICTIVES par l'API publique du serveur E2E (refusé si l'API n'est pas locale).
// 2. Se connecte en supradmin par l'écran, ouvre la page, et CONTRÔLE : le fil d'Ariane tiré des titres, aucune date
//    technique, aucun jargon, le refus dans une fenêtre de confirmation ; #780 : un motif trop court laisse le bouton
//    inactif et n'envoie RIEN, la règle est affichée, et un refus réussi se dit près du titre.
// 3. Capture quatre états : la liste, la fenêtre de refus (motif trop court), l'encadré du lien après « Valider », la
//    page après un refus réussi.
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
  CHARGEURS, DEMANDES, MOTIF_TROP_COURT, MOTIF_VALIDE, REGLE_AFFICHEE, STABILISATION_MS, THEMES,
  apiLocale, controlerLaCapture, controlerLeFil, controlerLeRefusBloque, controlerLeSucces, controlerLeTexte,
  nomDeCapture, resumeMarkdown,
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

  // Le refus passe par une fenêtre. #780 (R1) : un motif trop court laisse « Refuser la demande » inactif, la règle
  // est affichée, et un clic n'envoie RIEN au serveur (avant, deux 422 en production, sans un mot à l'écran).
  const refusEnvoyes = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/refuse')) refusEnvoyes.push(r.url()) })
  await bouton(carte(page, DEMANDES.A), 'Refuser').click()
  const fenetre = page.getByRole('dialog')
  const ouverte = await fenetre.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false)
  noter('« Refuser » ouvre une fenêtre de confirmation', ouverte ? null : 'aucune fenêtre : le refus part sans confirmation')
  if (ouverte) {
    await fenetre.locator('textarea').fill(MOTIF_TROP_COURT)
    const confirmer = bouton(fenetre, 'Refuser la demande')
    const inactif = (await confirmer.getAttribute('aria-disabled')) === 'true'
    const avant = refusEnvoyes.length
    // Playwright tient un bouton aria-disabled pour inactif et n'y clique pas : le clic est FORCÉ, comme celui d'une
    // personne qui clique quand même. Ce qui compte : rien ne part.
    await confirmer.click({ force: true, timeout: 5000 })
    await page.waitForTimeout(1500)
    noter('un motif trop court ne part pas, « Refuser la demande » inactif', controlerLeRefusBloque({ inactif, appels: refusEnvoyes.length - avant }))
    noter('la règle du motif est affichée', (await fenetre.innerText()).includes(REGLE_AFFICHEE) ? null : 'aucune règle dans la fenêtre')
  }
  await capturer(page, 'refus')
  if (ouverte) await bouton(fenetre, 'Annuler').click()

  // La validation : l'encadré du lien.
  await bouton(carte(page, DEMANDES.B), 'Valider').click()
  const lien = await bouton(page, 'Copier le lien').waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false)
  noter('la validation affiche l’encadré du lien', lien ? null : 'aucun lien d’activation affiché')
  await capturer(page, 'lien')
  if (lien) await bouton(page, "J'ai transmis le lien").click()

  // #780 (R3) : un refus réussi retire la carte et se dit près du titre, où va le focus, en nommant l'école.
  await bouton(carte(page, DEMANDES.A), 'Refuser').click()
  await fenetre.waitFor({ state: 'visible', timeout: 5000 })
  await fenetre.locator('textarea').fill(MOTIF_VALIDE)
  await bouton(fenetre, 'Refuser la demande').click()
  const partie = await carte(page, DEMANDES.A).waitFor({ state: 'detached', timeout: 10000 }).then(() => true, () => false)
  const statut = page.locator('[role="status"]').filter({ hasText: /refusée/ }).first()
  const message = await statut.innerText({ timeout: 5000 }).catch(() => '')
  const titre = await page.locator('h1').first().boundingBox().catch(() => null)
  const boite = message ? await statut.boundingBox().catch(() => null) : null
  const ecart = titre && boite ? Math.round(boite.y - titre.y) : null
  noter('un refus réussi est dit près du titre', controlerLeSucces({ partie, message, ecole: DEMANDES.A.nom_ecole, ecart }))
  await capturer(page, 'refus_reussi')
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
console.log(`#779/#780 demandes d'ouverture : ${controles.length} contrôles, ${rouges.length} ROUGE, ${captures.length} captures`)
for (const r of rouges) console.log(`  ROUGE ${r.controle} : ${r.defaut}`)
process.exit(rouges.length ? 1 : 0)

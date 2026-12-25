// #881 — au téléphone, un toast ne cache plus les commandes de la salle. L'élève 1 entre dans une visio EN COURS par le
// chemin du produit (sa fiche de séance, « Rejoindre le cours », le choix du mode). Puis, comme #816
// (parcours-coupure-visio.mjs), deux 404 rapprochés du heartbeat :
// 1. le serveur ferme sa participation (le VRAI 404 `participation_closed`) : le retour est dit par un toast ;
// 2. tout de suite après, un 404 SANS motif (seule CETTE réponse est réécrite au vol) : le bandeau « Votre présence
//    n'est plus suivie. » et son bouton « Revenir dans le cours » paraissent, le toast encore affiché.
// À cet instant, le parcours lit les rectangles de chaque toast et de chaque commande (Quitter, bandeau, Revenir), à
// 1920 et à 390 : aucun recouvrement. Captures clair/sombre, mêmes noms avant/après
// (`captures/toast-salle/toast-et-bandeau_<taille>_<thème>.png`).
//
// Jitsi ne se joue pas (aucun serveur, aucune sortie réseau) : un double de l'IFrame API est injecté avant le
// chargement, comme dans #816. Le store, le heartbeat, `join` et les réponses du serveur, sauf celle de l'étape 2, sont
// ceux du produit. Le signal suivant est déclenché par `visibilitychange`, que le produit écoute déjà.
//
// Usage : node e2e/parcours-toast-salle.mjs <jeu.json> <coupure-visio.php> <dossier du back> <dossier de sortie>
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { COMMANDES, constater, resumer } from './toast-salle.mjs'

const [fichierJeu, scriptPhp, back, sortie] = process.argv.slice(2)
if (!fichierJeu || !scriptPhp || !back || !sortie) {
  console.error('usage : parcours-toast-salle.mjs <jeu.json> <coupure-visio.php> <back> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'toast-salle')
mkdirSync(dossier, { recursive: true })
const HEARTBEAT = /\/lms\/seances\/\d+\/heartbeat$/
const JOIN = /\/lms\/seances\/\d+\/join$/

/** Le serveur, par le script de #816 : `monter`, `couper`. */
function serveur(action, id) {
  const fichier = join(sortie, 'toast-salle-seance.json')
  execFileSync('php', [scriptPhp, back, fichierJeu, fichier, action, ...(id ? [String(id)] : [])], { encoding: 'utf8' })
  return action === 'monter' ? JSON.parse(readFileSync(fichier, 'utf8')) : null
}

/** Le double de l'IFrame API (celui de #816) : un cadre, des écoutes, aucune sortie du navigateur. */
function fauxJitsi() {
  window.JitsiMeetExternalAPI = class {
    constructor(domaine, options) {
      this.ecoutes = new Map()
      const cadre = document.createElement('div')
      cadre.className = 'faux-jitsi'
      cadre.textContent = `Salle ${options?.roomName ?? ''} (double E2E de Jitsi)`
      cadre.style.cssText = 'display:flex;align-items:center;justify-content:center;height:100%;min-height:200px;'
      options?.parentNode?.appendChild(cadre)
    }

    addListener(evenement, rappel) {
      if (!this.ecoutes.has(evenement)) this.ecoutes.set(evenement, new Set())
      this.ecoutes.get(evenement).add(rappel)
    }

    removeListener(evenement, rappel) { this.ecoutes.get(evenement)?.delete(rappel) }
    executeCommand() {}
    dispose() {}
  }
}

const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(150)
    await page.screenshot({ path: join(dossier, `toast-et-bandeau_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

/** Le signal suivant, tout de suite. */
async function battre(page) {
  const reponse = page.waitForResponse((r) => HEARTBEAT.test(new URL(r.url()).pathname), { timeout: 15000 }).catch(() => null)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  return reponse
}

const attendreJoin = (page) => page.waitForResponse((r) => JOIN.test(new URL(r.url()).pathname), { timeout: 10000 }).catch(() => null)

/** L'élève entre dans la salle par sa fiche de séance ; rend une raison d'échec, ou null. */
async function entrer(page, id) {
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.etudiant, process.env.E2E_MOT_DE_PASSE)
  if (!connecte) return `connexion refusée : ${alerte}`
  await page.goto(`${BASE}/seances/${id}`, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  // Une reprise de participation (R8) d'un parcours précédent peut ouvrir le choix du mode par-dessus la fiche : il
  // intercepterait le clic. Elle est refusée par le geste réel, comme dans les autres parcours (« Ne pas rejoindre »).
  const nePas = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await nePas.isVisible().catch(() => false)) {
    await nePas.click()
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  }
  const entree = attendreJoin(page)
  const rejoindre = page.getByRole('button', { name: 'Rejoindre le cours' }).first()
  if (!(await rejoindre.waitFor({ timeout: 15000 }).then(() => true, () => false))) return '« Rejoindre le cours » absent de la fiche'
  await rejoindre.click()
  const r = await entree
  if (!r || r.status() >= 400) return `l’entrée est refusée (HTTP ${r ? r.status() : 'aucune réponse'})`
  const choix = page.getByRole('dialog', { name: 'Comment souhaitez-vous suivre ?' })
  if (await choix.waitFor({ timeout: 15000 }).then(() => true, () => false)) {
    await choix.getByRole('button', { name: 'Rejoindre le cours' }).click()
  }
  const montee = await page.locator('.visio-room').waitFor({ timeout: 15000 }).then(() => true, () => false)
  return montee ? null : 'la salle ne s’est pas montée'
}

/** Les rectangles des toasts affichés et des commandes de la salle, À CET INSTANT. */
const lireLesRectangles = (page) => page.evaluate((noms) => {
  const rect = (el) => {
    if (!el || el.getClientRects().length === 0) return null
    const r = el.getBoundingClientRect()
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
  }
  const bouton = (texte) => [...document.querySelectorAll('.visio-room button')].find((b) => b.textContent.trim() === texte)
  const elements = [bouton('Quitter le cours'), document.querySelector('.visio-room .presence-non-suivie'), bouton('Revenir dans le cours')]
  return {
    toasts: [...document.querySelectorAll('.toast-container [data-test^="toasts-"] > *')].map(rect).filter(Boolean),
    commandes: Object.fromEntries(noms.map((nom, i) => [nom, rect(elements[i])])),
  }
}, COMMANDES)

/** Deux 404 rapprochés ; rend les rectangles lus pendant que le toast ET le bandeau sont affichés. */
async function deuxCoupures(page, seance) {
  serveur('couper', seance.id)
  const retour = attendreJoin(page)
  await battre(page)
  await retour
  await page.locator('.toast-container [data-test^="toasts-"] > *').first().waitFor({ timeout: 5000 }).catch(() => {})
  // Le délai de #816 entre ses deux étapes : la présence rétablie, le heartbeat suivant repart (le toast, de 5 s, reste).
  await page.waitForTimeout(1500)
  await page.route((url) => HEARTBEAT.test(url.pathname), (route) => route.fulfill({
    status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Aucune participation active trouvée' }),
  }), { times: 1 })
  await battre(page)
  await page.locator('.visio-room .presence-non-suivie').waitFor({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(300)
  return lireLesRectangles(page)
}

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    const resultat = { taille: taille.nom, echec: null, constats: [] }
    const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
    try {
      await contexte.addInitScript(fauxJitsi)
      const page = await contexte.newPage()
      const seance = serveur('monter')
      resultat.seance = seance.id
      const echec = await entrer(page, seance.id)
      if (echec) {
        await page.screenshot({ path: join(dossier, `echec_entree_${taille.nom}.png`), fullPage: true }).catch(() => {})
        resultat.echec = echec
      } else {
        resultat.lu = await deuxCoupures(page, seance)
        resultat.constats = constater(resultat.lu)
        await capturerLesDeuxThemes(page, taille)
      }
    } catch (erreur) {
      // Le journal Playwright entier (14 lignes) : la première seule ne dit ni quel élément ni pourquoi.
      resultat.echec = `erreur du parcours : ${String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 14).join(' | ').slice(0, 1500)}`
    } finally {
      await contexte.close()
    }
    resultats.push(resultat)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'toast-salle.json'), JSON.stringify({ commandes: COMMANDES, resultats }, null, 2))
const { markdown, vert } = resumer(resultats)
writeFileSync(join(sortie, 'toast-salle.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

// #816 (écran de lms_backend#1903) — un 404 du heartbeat ne ferme plus la salle en silence. L'élève 1 entre dans une
// visio EN COURS par le chemin du produit (sa fiche de séance, « Rejoindre le cours », le choix du mode), puis le
// serveur interrompt sa présence de trois façons, l'une après l'autre, dans la même salle :
// 1. le serveur ferme sa participation (le service du produit, comme le détecteur d'inactivité) : le heartbeat suivant
//    reçoit le VRAI 404 `participation_closed` ; la salle doit rester, le retour être dit, une session neuve s'ouvrir ;
// 2. un 404 SANS motif, celui d'un serveur d'avant lms_backend#1903 : seule CETTE réponse du heartbeat est réécrite au
//    vol ; la salle doit rester, le bandeau le dire, « Revenir dans le cours » rétablir la présence ;
// 3. la visio se termine côté serveur : le VRAI 404 `visio_ended` ; la salle se ferme, et le motif est dit.
// Captures en clair et en sombre, grand écran et téléphone, sous les mêmes noms avant/après
// (`captures/coupure/<étape>_<taille>_<thème>.png`).
//
// Jitsi ne se joue pas dans l'E2E (aucun serveur, aucune sortie réseau) : `window.JitsiMeetExternalAPI` est un double
// injecté AVANT le chargement, que le produit prend à la place du script de visio.example.test. Le store, le heartbeat,
// `join`, et toutes les réponses du serveur, sauf celle de l'étape 2, sont ceux du produit.
//
// Le signal suivant est déclenché tout de suite, par l'événement que le produit écoute déjà (`visibilitychange`,
// stores/visio.js), plutôt que d'attendre 30 s.
//
// Usage : node e2e/parcours-coupure-visio.mjs <jeu.json> <coupure-visio.php> <dossier du back> <dossier de sortie>
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import {
  CONSTATS_COUPURE, NON_SUIVIE, apresLeRetour, constater, etatDeLaSalle, nouvelleSession, resumeCoupure,
} from './coupure-visio.mjs'

const [fichierJeu, scriptPhp, back, sortie] = process.argv.slice(2)
if (!fichierJeu || !scriptPhp || !back || !sortie) {
  console.error('usage : parcours-coupure-visio.mjs <jeu.json> <coupure-visio.php> <back> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'coupure')
mkdirSync(dossier, { recursive: true })
const HEARTBEAT = /\/lms\/seances\/\d+\/heartbeat$/
const JOIN = /\/lms\/seances\/\d+\/join$/

/** Le serveur, par le script de l'étape : `monter`, `couper`, `terminer`, `sessions`. */
function serveur(action, id) {
  const fichier = join(sortie, 'coupure-visio-seance.json')
  const sortiePhp = execFileSync('php', [scriptPhp, back, fichierJeu, fichier, action, ...(id ? [String(id)] : [])], { encoding: 'utf8' })
  if (action === 'monter') return JSON.parse(readFileSync(fichier, 'utf8'))
  return JSON.parse(sortiePhp.trim().split('\n').pop() || 'null')
}

/** Le double de l'IFrame API : il affiche un cadre, répond aux écoutes et aux commandes, et ne sort jamais du navigateur. */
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

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const salleVisible = (page) => page.locator('.visio-room').isVisible().catch(() => false)
const toasts = async (page) => (await page.locator('.toast-container').allInnerTexts().catch(() => [])).join(' ')
const bandeau = (page) => page.locator('.visio-room [role="status"]', { hasText: NON_SUIVIE })

/** Le signal suivant, tout de suite ; rend sa réponse (ou null si aucun n'est parti : la salle est déjà fermée). */
async function battre(page) {
  const reponse = page.waitForResponse((r) => HEARTBEAT.test(new URL(r.url()).pathname), { timeout: 15000 }).catch(() => null)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  return reponse
}

/** Attendre un `join` (le retour) sans échouer s'il ne vient pas : son absence est elle-même un constat. */
const attendreJoin = (page) => page.waitForResponse((r) => JOIN.test(new URL(r.url()).pathname), { timeout: 10000 }).catch(() => null)

/** L'élève entre dans la salle par sa fiche de séance ; rend une raison d'échec, ou null. */
async function entrer(page, id) {
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.etudiant, process.env.E2E_MOT_DE_PASSE)
  if (!connecte) return `connexion refusée : ${alerte}`
  await page.goto(`${BASE}/seances/${id}`, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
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

/** Les trois interruptions, dans l'ordre, dans la même salle ; chaque lecture est faite même si la salle a disparu. */
async function interrompre(page, seance, taille) {
  const lectures = {}
  // 1. Le serveur ferme la participation ; le vrai 404 `participation_closed`.
  const avant = serveur('sessions', seance.id)
  serveur('couper', seance.id)
  const retour = attendreJoin(page)
  await battre(page)
  await retour
  await page.waitForTimeout(800)
  lectures.retourInfo = await toasts(page)
  lectures.retourSalle = etatDeLaSalle(await salleVisible(page))
  await capturerLesDeuxThemes(page, 'retour', taille)
  lectures.retourSessions = nouvelleSession(avant, serveur('sessions', seance.id))

  // 2. Un 404 sans motif (serveur d'avant #1903) : CETTE réponse seule est réécrite.
  await page.route((url) => HEARTBEAT.test(url.pathname), (route) => route.fulfill({
    status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Aucune participation active trouvée' }),
  }), { times: 1 })
  await battre(page)
  await page.waitForTimeout(800)
  lectures.sansMotifSalle = etatDeLaSalle(await salleVisible(page))
  lectures.sansMotifBandeau = (await bandeau(page).allInnerTexts().catch(() => [])).join(' ')
  await capturerLesDeuxThemes(page, 'sans-motif', taille)
  const revenir = page.getByRole('button', { name: 'Revenir dans le cours' })
  if (await revenir.isVisible().catch(() => false)) {
    const rejointe = attendreJoin(page)
    await revenir.click()
    await rejointe
    await page.waitForTimeout(800)
  }
  lectures.sansMotifApres = apresLeRetour(await salleVisible(page), await bandeau(page).isVisible().catch(() => false))

  // 3. La visio se termine côté serveur ; le vrai 404 `visio_ended`.
  serveur('terminer', seance.id)
  await battre(page)
  await page.waitForTimeout(800)
  lectures.termineeInfo = await toasts(page)
  lectures.termineeSalle = etatDeLaSalle(await salleVisible(page))
  await capturerLesDeuxThemes(page, 'terminee', taille)
  return lectures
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
        resultat.constats = constater(await interrompre(page, seance, taille))
      }
    } catch (erreur) {
      resultat.echec = `erreur du parcours : ${String(erreur?.message ?? erreur).split('\n')[0]}`
    } finally {
      await contexte.close()
    }
    resultats.push(resultat)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'coupure-visio.json'), JSON.stringify({ attendus: CONSTATS_COUPURE, resultats }, null, 2))
const { markdown, vert } = resumeCoupure(resultats)
writeFileSync(join(sortie, 'coupure-visio.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

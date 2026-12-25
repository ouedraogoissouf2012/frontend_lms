// #882 — après la fin de la visio, la fiche de la séance relit son état. L'élève 1 entre dans une visio EN COURS par le
// chemin du produit (sa fiche, « Rejoindre le cours », le choix du mode). Puis la visio se termine côté serveur, par le
// service du produit (script de #816, `terminer`) : le heartbeat suivant reçoit le VRAI 404 `visio_ended`, la salle
// se ferme, et l'élève est de retour sur la fiche. Elle doit dire l'état réel : plus de « COURS EN DIRECT », plus de
// « Rejoindre le cours », le bandeau « Fenêtre visio fermée » (#889). À 1920 et 390 ; captures clair/sombre, mêmes noms
// avant/après (`captures/fiche-apres-fin/fiche-apres-fin_<taille>_<thème>.png`).
//
// Jitsi ne se joue pas : un double de l'IFrame API est injecté avant le chargement, comme dans #816. Le store, le
// heartbeat, `join`, et toutes les réponses du serveur sont ceux du produit. Le signal suivant est déclenché par
// `visibilitychange`, que le produit écoute déjà.
//
// Usage : node e2e/parcours-fiche-apres-fin.mjs <jeu.json> <coupure-visio.php> <dossier du back> <dossier de sortie>
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { constater, resumer } from './fiche-apres-fin.mjs'

const [fichierJeu, scriptPhp, back, sortie] = process.argv.slice(2)
if (!fichierJeu || !scriptPhp || !back || !sortie) {
  console.error('usage : parcours-fiche-apres-fin.mjs <jeu.json> <coupure-visio.php> <back> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'fiche-apres-fin')
mkdirSync(dossier, { recursive: true })
const HEARTBEAT = /\/lms\/seances\/\d+\/heartbeat$/
const JOIN = /\/lms\/seances\/\d+\/join$/

/** Le serveur, par le script de #816 : `monter`, `terminer`. */
function serveur(action, id) {
  const fichier = join(sortie, 'fiche-apres-fin-seance.json')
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
    await page.screenshot({ path: join(dossier, `fiche-apres-fin_${taille.nom}_${theme}.png`), fullPage: true })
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

/** La visio se termine côté serveur ; rend ce que la fiche dit, la salle fermée. */
async function terminer(page, seance) {
  serveur('terminer', seance.id)
  await battre(page)
  const fermee = await page.locator('.visio-room').waitFor({ state: 'detached', timeout: 15000 }).then(() => true, () => false)
  // La fiche a le temps de relire son état (une requête), et rien de plus.
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  await page.waitForTimeout(800)
  const fiche = page.locator('.seance-details').first()
  return {
    salleFermee: fermee,
    texteFiche: await fiche.innerText().catch(() => ''),
    boutons: await fiche.locator('button').allInnerTexts().catch(() => []),
  }
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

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
        resultat.lu = await terminer(page, seance)
        resultat.constats = constater(resultat.lu)
        await capturerLesDeuxThemes(page, taille)
      }
    } catch (erreur) {
      resultat.echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
    } finally {
      await contexte.close()
    }
    resultats.push(resultat)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'fiche-apres-fin.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumer(resultats)
writeFileSync(join(sortie, 'fiche-apres-fin.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

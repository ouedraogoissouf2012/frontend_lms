// #887 — le refus de démarrage de `DemarrerLaVisio` se lit sur SON fond, dans les deux thèmes. L'enseignant 1 :
// 1. sur « Mes séances », la carte de la séance « programmée » (fond sombre dans les deux thèmes) : « Démarrer
//    maintenant », le démarrage COUPÉ une fois (LIMITE DÉCLARÉE : une panne réseau simulée, `route.abort` sur
//    `start-visio`) ; le refus paraît, la séance reste programmée ;
// 2. sur la fiche de la séance : « Démarrer le cours », coupé de même.
// À chaque fois, en clair puis en sombre (le thème EXACTEMENT comme l'application), le parcours lit la couleur CALCULÉE
// du refus (`.demarrer-erreur`) et les fonds sous lui (lui puis ses ancêtres), et en tire le contraste WCAG (≥ 4,5:1).
// 1920 puis 390 (la même session, page redimensionnée). Captures `captures/contraste-demarrer/<lieu>_<taille>_<thème>.png`.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, la séance de e2e/contraste-demarrer.php, le dossier de sortie.
// Sorties : contraste-demarrer.json, contraste-demarrer.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-contraste-demarrer.mjs <jeu.json> <contraste-demarrer-seance.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { constater, constatsContraste, lectureDuContraste, resumeContraste } from './contraste-demarrer.mjs'

const [fichierJeu, fichierSeance, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeance || !sortie) {
  console.error('usage : parcours-contraste-demarrer.mjs <jeu.json> <contraste-demarrer-seance.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seance = JSON.parse(readFileSync(fichierSeance, 'utf8'))
const dossier = join(sortie, 'captures', 'contraste-demarrer')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const START = new RegExp(`/seances/${seance.id}/start-visio$`)

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

/** La couleur calculée du refus et les fonds calculés sous lui, de lui vers la racine. */
const lireLeRefus = (refus) => refus.evaluate((e) => {
  const fonds = []
  for (let n = e; n && n.nodeType === 1; n = n.parentElement) fonds.push(getComputedStyle(n).backgroundColor)
  return { couleur: getComputedStyle(e).color, fonds }
}).catch(() => null)

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})

/** Sortir du choix du mode par le geste réel ; une reprise (R8) le rouvrirait par-dessus l'écran. */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await bouton.isVisible().catch(() => false)) await bouton.click()
  await attendreRendu(page)
}

/** Couper le démarrage une fois, cliquer, lire le refus dans les deux thèmes, capturer. */
async function refuserEtLire(page, lieu, conteneur, libelle, taille, lectures) {
  const bouton = conteneur.getByRole('button', { name: libelle }).first()
  if (!(await bouton.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    return `« ${libelle} » absent (${lieu})`
  }
  await bouton.scrollIntoViewIfNeeded()
  await page.route((url) => START.test(new URL(url.href).pathname), (route) => route.abort('failed'), { times: 1 })
  await bouton.click()
  const refus = conteneur.locator('.demarrer-erreur').first()
  if (!(await refus.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    return `aucun refus sous « ${libelle} » (${lieu})`
  }
  await refus.scrollIntoViewIfNeeded()
  for (const [theme, sombre] of [['Clair', false], ['Sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    lectures[`${lieu}${theme}`] = lectureDuContraste(await lireLeRefus(refus))
    await page.screenshot({ path: join(dossier, `${lieu}_${taille.nom}_${theme.toLowerCase()}.png`) })
  }
  await basculer(page, false)
  return null
}

async function parcourir(page, taille, lectures) {
  await page.setViewportSize({ width: taille.width, height: taille.height })
  await page.goto(`${BASE}/teacher/seances`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  const carte = page.locator('.seance-card', { hasText: seance.plage }).first()
  if (!(await carte.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    return `carte de la séance ${seance.plage} absente de « Mes séances »`
  }
  const refusCarte = await refuserEtLire(page, 'carte', carte, 'Démarrer maintenant', taille, lectures)
  if (refusCarte) return refusCarte

  await page.goto(`${BASE}/seances/${seance.id}`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  return refuserEtLire(page, 'fiche', page.locator('.seance-details').first(), 'Démarrer le cours', taille, lectures)
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  const contexte = await navigateur.newContext()
  const page = await contexte.newPage()
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.enseignant, process.env.E2E_MOT_DE_PASSE)
  for (const taille of TAILLES) {
    const lectures = {}
    let echec = connecte ? null : `connexion refusée : ${alerte}`
    if (!echec) {
      try {
        echec = await parcourir(page, taille, lectures)
      } catch (erreur) {
        echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
        await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
      }
    }
    resultats.push({ taille: taille.nom, echec, lectures, constats: constater(constatsContraste(), lectures) })
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'contraste-demarrer.json'), JSON.stringify({ seance, resultats }, null, 2))
const { markdown, vert } = resumeContraste(resultats)
writeFileSync(join(sortie, 'contraste-demarrer.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

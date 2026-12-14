// #796 (remarque n° 12) — « Quitter le cours » propose de terminer la séance. L'enseignant 1 entre dans la salle d'une
// visio EN COURS (le vrai `join`), clique « Quitter le cours » : la fenêtre de départ s'ouvre avant toute sortie. Au
// grand écran, « Terminer la séance pour tous » (end-visio, la visio relue terminée, puis « Faire l'appel ») ; au
// téléphone, « Quitter seulement » (la sortie, la visio relue toujours active). Captures en clair et en sombre, sous les
// mêmes noms avant/après (`captures/depart/<étape>_<taille>_<thème>.png`).
//
// LIMITE DÉCLARÉE : aucun serveur Jitsi en CI. Le constructeur `JitsiMeetExternalAPI` est simulé (FAUX_JITSI) : la
// salle s'ouvre sans vidéo. Tout le reste est réel : `join`, `end-visio`, `leave`, l'appel, et leurs relectures.
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, les séances montées par e2e/depart-visio.php, le dossier de sortie.
// Sorties : depart-visio.json, depart-visio.md, captures. Code de sortie 1 dès qu'un constat attendu manque.
//
// Usage : node e2e/parcours-depart-visio.mjs <jeu.json> <depart-visio-seances.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { bouton } from './gestes.mjs'
import { lireApi } from './fonctionnels.mjs'
import { TAILLES } from './formulaires.mjs'
import { FAUX_JITSI, constater, constatsDepart, lectureDeLIssue, resumeDepart } from './depart-visio.mjs'

const [fichierJeu, fichierSeances, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeances || !sortie) {
  console.error('usage : parcours-depart-visio.mjs <jeu.json> <depart-visio-seances.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seances = JSON.parse(readFileSync(fichierSeances, 'utf8'))
const dossier = join(sortie, 'captures', 'depart')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const texteDe = async (locator) => (await locator.allInnerTexts().catch(() => [])).join(' ').replace(/\s+/g, ' ')
const statutVisio = async (page, id) => (await lireApi(page, `/lms/seances/${id}/details`)).corps?.data?.visio?.status ?? null

/** La salle de la séance ouverte par la carte (« Rejoindre »), puis le choix du mode. */
async function entrerDansLaSalle(page, seance) {
  await page.goto(`${BASE}/teacher/seances`, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  const carte = page.locator('.seance-card', { hasText: seance.plage }).first()
  if (!(await carte.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    return `carte de la visio en cours (${seance.plage}) introuvable sur /teacher/seances`
  }
  // Le bouton porte une icône (`fa-dot-circle-o`, sans aria-hidden) : son glyphe entre dans le nom accessible.
  // `bouton` (gestes.mjs) tolère l'icône, jamais un autre mot.
  await bouton(carte, 'Rejoindre').click()
  const choix = page.getByRole('dialog', { name: 'Comment souhaitez-vous suivre ?' })
  if (!(await choix.waitFor({ timeout: ATTENTE }).then(() => true, () => false))) return 'le choix du mode n’a pas paru après « Rejoindre »'
  await choix.getByRole('button', { name: 'Rejoindre le cours' }).click()
  const quitter = page.getByRole('button', { name: 'Quitter le cours' })
  return (await quitter.waitFor({ timeout: ATTENTE }).then(() => true, () => false)) ? null : 'la salle ne s’est pas ouverte'
}

/** Une taille : entrer, « Quitter le cours », lire la fenêtre, puis la voie de la taille. */
async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  await contexte.addInitScript(FAUX_JITSI)
  const page = await contexte.newPage()
  const seance = seances[taille.nom]
  const constats = constatsDepart(taille.nom)
  const lectures = {}
  const appelsFin = []
  page.on('response', (r) => { if (new URL(r.url()).pathname.endsWith(`/seances/${seance.id}/end-visio`)) appelsFin.push(r.status()) })
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.enseignant, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return { echec: `connexion refusée : ${alerte}`, constats: constater(constats, lectures) }
    const refus = await entrerDansLaSalle(page, seance)
    if (refus) return { echec: refus, constats: constater(constats, lectures) }

    await page.getByRole('button', { name: 'Quitter le cours' }).click()
    await page.waitForTimeout(800)
    lectures.fenetre = await texteDe(page.locator('[role="dialog"]'))
    await capturerLesDeuxThemes(page, 'fenetre', taille)

    const voie = taille.nom === 'grand' ? 'Terminer la séance pour tous' : 'Quitter seulement'
    const boutonDeLaVoie = page.getByRole('button', { name: voie })
    if (await boutonDeLaVoie.isVisible().catch(() => false)) {
      await boutonDeLaVoie.click()
      await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
      await page.waitForTimeout(1200)
    }
    lectures.issue = lectureDeLIssue(appelsFin[0] ?? null, await statutVisio(page, seance.id))
    if (taille.nom === 'grand') {
      lectures.apres = await texteDe(page.locator('[role="dialog"]'))
      await capturerLesDeuxThemes(page, 'terminee', taille)
    }
    return { echec: null, constats: constater(constats, lectures) }
  } catch (erreur) {
    // Un échec du parcours se VOIT : l'écran au moment de l'erreur, sous un nom fixe.
    await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
    throw erreur
  } finally {
    await contexte.close()
  }
}

/**
 * L'erreur et son journal Playwright (« waiting for getByRole(…) », « <nav …> intercepts pointer events ») : la première
 * ligne seule ne dit ni quel bouton ni pourquoi.
 */
const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    let resultat
    try {
      resultat = { taille: taille.nom, ...(await parcourir(navigateur, taille)) }
    } catch (erreur) {
      resultat = { taille: taille.nom, echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] }
    }
    resultats.push(resultat)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'depart-visio.json'), JSON.stringify({ seances, resultats }, null, 2))
const { markdown, vert } = resumeDepart(resultats)
writeFileSync(join(sortie, 'depart-visio.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

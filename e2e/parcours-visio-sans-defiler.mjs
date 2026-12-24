// #857 (remarque n° 7 du test 2) — « Démarrer maintenant » mène DIRECTEMENT à la suite, sans défiler. À chaque taille
// (1920 et 390), l'enseignant 1, sur « Mes séances », amène la carte dans la vue (son geste), clique, et le parcours ne
// fait plus défiler RIEN : il lit où sont les choses dans la fenêtre (`getBoundingClientRect` contre `innerHeight`), et
// qu'aucun autre élément ne les recouvre (`elementFromPoint` en leur centre : la barre de navigation fixe du téléphone).
// 1. pendant que `start-visio` est en vol (sa réponse est retardée, jamais réécrite) : l'état « Démarrage de la
//    visio… » à l'endroit du bouton ;
// 2. après : la salle (son choix du mode, qui la précède) au premier plan, entièrement visible ;
// 3. sur une 2ᵉ séance, le démarrage est réel et l'entrée (`join`) est COUPÉE (LIMITE DÉCLARÉE : une panne réseau
//    simulée, `route.abort`) : le motif à côté du bouton de la carte, visible.
// Puis l'apprenant 1, sur la fiche de la séance démarrée : « Rejoindre le cours » coupé une fois (motif à côté du
// bouton), puis retardé (« Ouverture de la visio… » à l'endroit du bouton), et la salle au premier plan.
// Captures en clair et en sombre, mêmes noms avant/après (`captures/visio-sans-defiler/<étape>_<taille>_<thème>.png`).
//
// Jitsi ne se joue pas : le parcours s'arrête au choix du mode (« Ne pas rejoindre »), qui ne charge aucune visio.
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, les séances montées par e2e/visio-sans-defiler.php, la sortie.
// Sorties : visio-sans-defiler.json, visio-sans-defiler.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-visio-sans-defiler.mjs <jeu.json> <visio-sans-defiler-seances.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import {
  CONSTATS_SANS_DEFILER, constater, lectureDeLaSalle, lectureDesAppels, lectureDesEtats, lectureDuMotif, lectureEnVue, resumeSansDefiler,
} from './visio-sans-defiler.mjs'

const [fichierJeu, fichierSeances, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeances || !sortie) {
  console.error('usage : parcours-visio-sans-defiler.mjs <jeu.json> <visio-sans-defiler-seances.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seances = JSON.parse(readFileSync(fichierSeances, 'utf8'))
const dossier = join(sortie, 'captures', 'visio-sans-defiler')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
// Le retard donné à la réponse (jamais réécrite) : le temps de lire l'état d'attente et de le capturer.
const RETARD_MS = 3000
const SALLE = '.mode-choix__carte, .visio-room'

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const vueDe = (page) => page.evaluate(() => ({ largeur: window.innerWidth, hauteur: window.innerHeight }))
// Le rectangle, et si un AUTRE élément recouvre son centre (la barre de navigation fixe du téléphone, par exemple).
const rectDe = (cible) => cible.evaluate((e) => {
  const r = e.getBoundingClientRect()
  const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  const couvert = !(dessus && (dessus === e || e.contains(dessus)))
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height, couvert }
}).catch(() => null)
const texteDe = (cible) => cible.evaluate((e) => e.innerText).catch(() => '')
const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const chemin = (motif) => (url) => motif.test(new URL(url).pathname)
const statutDe = (page, motif) => page.waitForResponse((r) => chemin(motif)(r.url()), { timeout: ATTENTE })
  .then((r) => r.status(), () => null)
const pause = (ms) => new Promise((r) => { setTimeout(r, ms) })

/** Une réponse du serveur RETARDÉE une fois (jamais réécrite) : l'état d'attente se lit. */
const retarder = (page, motif) => page.route((url) => chemin(motif)(url.href), async (route) => {
  await pause(RETARD_MS)
  await route.continue()
}, { times: 1 })

/** Une panne réseau simulée, une fois (LIMITE DÉCLARÉE) : l'échec se lit. */
const couper = (page, motif) => page.route((url) => chemin(motif)(url.href), (route) => route.abort('failed'), { times: 1 })

/** La salle, ou son choix du mode, telle qu'elle est À CET INSTANT (le parcours ne fait rien défiler). */
async function lireLaSalle(page) {
  const salle = page.locator(SALLE).first()
  const vue = await salle.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false)
  return lectureDeLaSalle(vue ? await rectDe(salle) : null, await vueDe(page))
}

/** Sortir du choix du mode par le geste réel ; sans cela, la reprise (R8) le rouvrirait par-dessus l'écran suivant. */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await bouton.isVisible().catch(() => false)) await bouton.click()
  await attendreRendu(page)
}

/** Une page connectée, à la taille ; une reprise de participation (R8) proposée à l'arrivée est refusée. */
async function ouvrir(navigateur, taille, compte, url) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const { connecte, alerte } = await connecter(page, BASE, compte, process.env.E2E_MOT_DE_PASSE)
  if (!connecte) return { contexte, page, echec: `connexion refusée : ${alerte}` }
  await page.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  return { contexte, page, echec: null }
}

/** Le bouton de démarrage de la carte désignée par sa plage, amené dans la vue (le geste de l'enseignant). */
async function boutonDeLaCarte(page, seance) {
  const carte = page.locator('.seance-card', { hasText: seance.plage }).first()
  if (!(await carte.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) return { carte: null }
  const bouton = carte.getByRole('button', { name: 'Démarrer maintenant' })
  if (!(await bouton.isVisible().catch(() => false))) return { carte, bouton: null }
  await bouton.scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  return { carte, bouton, element: await bouton.elementHandle() }
}

/** L'enseignant : démarrer (attente, appels, salle), puis l'entrée coupée sur la 2ᵉ séance (motif). */
async function enseignant(navigateur, taille, lectures) {
  const { contexte, page, echec } = await ouvrir(navigateur, taille, jeu.comptes.enseignant, '/teacher/seances')
  try {
    if (echec) return echec
    const { demarrer, echec: enEchec } = seances[taille.nom]
    const d = await boutonDeLaCarte(page, demarrer)
    if (!d.bouton) return `« Démarrer maintenant » absent de la carte ${demarrer.plage}`
    const start = new RegExp(`/seances/${demarrer.id}/start-visio$`)
    const entree = new RegExp(`/seances/${demarrer.id}/join$`)
    await retarder(page, start)
    const statuts = { start: statutDe(page, start), join: statutDe(page, entree) }
    await d.bouton.click()
    await page.waitForTimeout(400)
    const vue = await vueDe(page)
    lectures.attente = lectureEnVue(await texteDe(d.element), await rectDe(d.element), vue)
    await capturerLesDeuxThemes(page, 'demarrage', taille)
    lectures.appels = lectureDesAppels({ start: await statuts.start, join: await statuts.join })
    lectures.salle = await lireLaSalle(page)
    await capturerLesDeuxThemes(page, 'salle', taille)
    await nePasRejoindre(page)

    const e = await boutonDeLaCarte(page, enEchec)
    if (!e.bouton) return `« Démarrer maintenant » absent de la carte ${enEchec.plage}`
    const startEchec = statutDe(page, new RegExp(`/seances/${enEchec.id}/start-visio$`))
    await couper(page, new RegExp(`/seances/${enEchec.id}/join$`))
    await e.bouton.click()
    await startEchec
    await page.waitForTimeout(1500)
    const motif = page.locator('.seance-card', { hasText: enEchec.plage }).first().locator('[role="alert"]').first()
    const lu = await motif.isVisible().catch(() => false)
    lectures.echec = lectureDuMotif(lu ? await texteDe(motif) : '', lu ? await rectDe(motif) : null, await vueDe(page))
    await capturerLesDeuxThemes(page, 'echec', taille)
    await nePasRejoindre(page)
    return null
  } catch (erreur) {
    await page.screenshot({ path: join(dossier, `erreur-enseignant_${taille.nom}.png`), fullPage: true }).catch(() => {})
    throw erreur
  } finally {
    await contexte.close()
  }
}

/** L'apprenant, sur la fiche de la séance démarrée : entrée coupée (motif), puis retardée (attente), puis la salle. */
async function apprenant(navigateur, taille, lectures) {
  const { id } = seances[taille.nom].demarrer
  const { contexte, page, echec } = await ouvrir(navigateur, taille, jeu.comptes.etudiant, `/seances/${id}`)
  try {
    if (echec) return echec
    const entree = new RegExp(`/seances/${id}/join$`)
    const bouton = page.getByRole('button', { name: 'Rejoindre le cours' }).first()
    if (!(await bouton.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
      return '« Rejoindre le cours » absent de la fiche de séance'
    }
    // #889 : avant tout geste, les états de la visio que la fiche affiche (un seul attendu).
    lectures.apprenantEtat = lectureDesEtats(await texteDe(page.locator('.seance-details').first()))
    await bouton.scrollIntoViewIfNeeded()
    const element = await bouton.elementHandle()

    await couper(page, entree)
    await element.click()
    await page.waitForTimeout(1500)
    const motif = page.locator('.seance-details [role="alert"]').first()
    const lu = await motif.isVisible().catch(() => false)
    lectures.apprenantEchec = lectureDuMotif(lu ? await texteDe(motif) : '', lu ? await rectDe(motif) : null, await vueDe(page))
    await capturerLesDeuxThemes(page, 'apprenant-echec', taille)

    await retarder(page, entree)
    await element.click()
    await page.waitForTimeout(400)
    lectures.apprenantAttente = lectureEnVue(await texteDe(element), await rectDe(element), await vueDe(page))
    lectures.apprenantSalle = await lireLaSalle(page)
    await capturerLesDeuxThemes(page, 'apprenant-salle', taille)
    await nePasRejoindre(page)
    return null
  } catch (erreur) {
    await page.screenshot({ path: join(dossier, `erreur-apprenant_${taille.nom}.png`), fullPage: true }).catch(() => {})
    throw erreur
  } finally {
    await contexte.close()
  }
}

/** L'erreur et son journal Playwright : la première ligne seule ne dit ni quel bouton ni pourquoi. */
const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    const lectures = {}
    let echec = null
    try {
      echec = await enseignant(navigateur, taille, lectures)
      if (!echec) echec = await apprenant(navigateur, taille, lectures)
    } catch (erreur) {
      echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
    }
    resultats.push({ taille: taille.nom, echec, lectures, constats: constater(lectures) })
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'visio-sans-defiler.json'), JSON.stringify({ seances, attendus: CONSTATS_SANS_DEFILER, resultats }, null, 2))
const { markdown, vert } = resumeSansDefiler(resultats)
writeFileSync(join(sortie, 'visio-sans-defiler.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

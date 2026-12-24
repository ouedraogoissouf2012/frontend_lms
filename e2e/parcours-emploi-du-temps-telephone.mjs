// #861 (remarque n° 10 du test 2) — l'emploi du temps au téléphone, en émulation mobile RÉELLE (viewport méta,
// tactile, densité 3 ; gestes par `tap`), à 390 px et à 600 px, puis en grand écran pour vérifier qu'il n'est pas
// dégradé. Le parcours ne fait défiler RIEN : il lit où sont les choses (`getBoundingClientRect` contre la fenêtre,
// `elementFromPoint` en leur centre) et la largeur du document.
// 1. l'enseignant 1, au téléphone, sur son emploi du temps : la liste (pas de mois coupé) ; toucher la séance du jour
//    ouvre sa fiche, « Démarrer le cours » visible à l'arrivée ; il la démarre (start et join du produit), puis « Ne
//    pas rejoindre ». Si le toucher n'ouvre pas la fiche (le front d'avant), le parcours y va par l'adresse, pour que
//    la séance soit démarrée et que l'apprenant ait quelque chose à rejoindre ;
// 2. l'apprenant 1, au téléphone : la liste ; toucher la séance du jour ouvre sa fiche, « Rejoindre le cours » visible
//    à l'arrivée ; le toucher ouvre la fenêtre « Rejoindre le cours » : carte et « Enregistrement de la séance » dans
//    la largeur, son bouton visible sans défiler ; puis le Calendrier de l'année (liste, « Mois » non proposé) ;
// 3. l'apprenant à 600 px : les mêmes lectures, sans la fenêtre ;
// 4. l'apprenant en grand écran : la grille du mois, le sélecteur, cliquer la séance ouvre sa fenêtre ; le Calendrier
//    de l'année en grille.
// Captures en clair et en sombre (`captures/emploi-du-temps-telephone/<étape>_<taille>_<thème>.png`).
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, la séance montée par e2e/emploi-du-temps-telephone.php, la sortie.
// Sorties : emploi-du-temps-telephone.json, emploi-du-temps-telephone.md, captures. Code 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-emploi-du-temps-telephone.mjs <jeu.json> <emploi-du-temps-telephone-seance.json> <sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import {
  CONSTATS_861, TAILLES_861, constater, lectureDeLaFenetre, lectureDeLaFiche, lectureDeLaVue, lectureDuCalendrier,
  lectureDuChoix, lectureEnVue, resume861,
} from './emploi-du-temps-telephone.mjs'

const [fichierJeu, fichierSeance, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeance || !sortie) {
  console.error('usage : parcours-emploi-du-temps-telephone.mjs <jeu.json> <seance.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seance = JSON.parse(readFileSync(fichierSeance, 'utf8'))
const dossier = join(sortie, 'captures', 'emploi-du-temps-telephone')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturer(page, etape, taille) {
  const themes = taille.nom === 'grand' ? [['clair', false]] : [['clair', false], ['sombre', true]]
  for (const [theme, sombre] of themes) {
    await basculer(page, sombre)
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const vueDe = (page) => page.evaluate(() => ({ largeur: window.innerWidth, hauteur: window.innerHeight }))
const rectDe = (cible) => cible.evaluate((e) => {
  const r = e.getBoundingClientRect()
  const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  const couvert = !(dessus && (dessus === e || e.contains(dessus)))
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height, couvert }
}).catch(() => null)
const visible = (locator) => locator.first().isVisible().catch(() => false)
const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const toucher = (taille, locator) => (taille.mobile ? locator.tap() : locator.click())

/** Sortir du choix du mode par le geste réel ; sans cela, la reprise (R8) le rouvrirait sur l'écran suivant. */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await bouton.isVisible().catch(() => false)) await bouton.click()
  await attendreRendu(page)
}

async function ouvrir(navigateur, taille, compte, url) {
  const contexte = await navigateur.newContext({
    viewport: { width: taille.width, height: taille.height },
    ...(taille.mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}),
  })
  const page = await contexte.newPage()
  const { connecte, alerte } = await connecter(page, BASE, compte, process.env.E2E_MOT_DE_PASSE)
  if (!connecte) return { contexte, page, echec: `connexion refusée : ${alerte}` }
  await page.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  return { contexte, page, echec: null }
}

/** L'emploi du temps : grille du mois, liste, débordement du document en largeur. */
async function lireLaVue(page) {
  await page.locator('.calendar-container').waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
  await page.waitForTimeout(800)
  const largeurs = await page.evaluate(() => ({ largeurDocument: document.documentElement.scrollWidth, largeurVue: window.innerWidth }))
  return lectureDeLaVue({ grille: await visible(page.locator('.calendrier-lms')), liste: await visible(page.locator('.compact-agenda')), ...largeurs })
}

/** Toucher la séance du jour dans la liste ; la fiche, puis le bouton attendu, LÀ OÙ il est à l'arrivée. */
async function toucherLaSeance(page, taille, libelleBouton) {
  const element = page.locator('.agenda-item', { hasText: seance.plage }).first()
  if (!(await element.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    return { ouverte: false, fiche: `séance ${seance.plage} absente de la liste`, bouton: null }
  }
  await toucher(taille, element)
  const ouverte = await page.waitForURL((u) => u.pathname === `/seances/${seance.id}`, { timeout: 8000 }).then(() => true, () => false)
  const fiche = lectureDeLaFiche(new URL(page.url()).pathname, seance.id)
  if (!ouverte) return { ouverte, fiche, bouton: null }
  const bouton = page.getByRole('button', { name: libelleBouton }).first()
  await bouton.waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
  await page.waitForTimeout(800)
  return { ouverte, fiche, bouton: lectureEnVue(await bouton.innerText().catch(() => ''), await rectDe(bouton), await vueDe(page)) }
}

/** Le Calendrier de l'année : grille, liste, bouton « Mois ». */
async function lireLeCalendrier(page, taille, lectures) {
  await page.goto(`${BASE}/calendrier`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await page.locator('.cal-carte').waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
  await page.waitForTimeout(800)
  const liste = (await visible(page.locator('.cal-liste'))) || (await visible(page.locator('.cal-carte .cal-aide')))
  lectures.calendrier = lectureDuCalendrier({
    grille: await visible(page.locator('.calendrier-lms')), liste, boutonMois: await visible(page.locator('[data-vue="mois"]')),
  })
  await capturer(page, 'calendrier', taille)
}

/** L'enseignant au téléphone : la liste, la fiche, « Démarrer le cours », puis le démarrage réel. */
async function enseignant(navigateur, taille, lectures) {
  const { contexte, page, echec } = await ouvrir(navigateur, taille, jeu.comptes.enseignant, '/teacher/schedule')
  try {
    if (echec) return echec
    lectures.enseignantVue = await lireLaVue(page)
    await capturer(page, 'enseignant-liste', taille)
    const t = await toucherLaSeance(page, taille, 'Démarrer le cours')
    lectures.enseignantFiche = t.fiche
    lectures.enseignantBouton = t.bouton
    await capturer(page, 'enseignant-fiche', taille)
    if (!t.ouverte) {
      await nePasRejoindre(page)
      await page.goto(`${BASE}/seances/${seance.id}`, { waitUntil: 'domcontentloaded' })
      await attendreRendu(page)
    }
    const demarrer = page.getByRole('button', { name: 'Démarrer le cours' }).first()
    if (!(await demarrer.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
      return '« Démarrer le cours » absent de la fiche : la séance ne peut être démarrée'
    }
    await demarrer.scrollIntoViewIfNeeded()
    const start = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith(`/seances/${seance.id}/start-visio`), { timeout: ATTENTE })
      .then((r) => r.status(), () => null)
    await toucher(taille, demarrer)
    const statut = await start
    await page.locator('.mode-choix__carte, .visio-room').first().waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
    await nePasRejoindre(page)
    return statut === 200 ? null : `démarrage de la séance refusé (start-visio ${statut ?? 'absent'})`
  } finally {
    await contexte.close()
  }
}

/** L'apprenant : la vue, la fiche et son bouton, la fenêtre (au téléphone), le Calendrier de l'année. */
async function apprenant(navigateur, taille, lectures) {
  const { contexte, page, echec } = await ouvrir(navigateur, taille, jeu.comptes.etudiant, '/student/schedule')
  try {
    if (echec) return echec
    lectures.vue = await lireLaVue(page)
    await capturer(page, 'liste', taille)
    if (taille.nom === 'grand') {
      lectures.selecteur = (await visible(page.locator('.view-selector'))) ? 'sélecteur visible' : 'sélecteur caché'
      const evenement = page.locator('.calendrier-lms .event-item', { hasText: seance.debut }).first()
      if (await evenement.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false)) {
        await evenement.click()
        await page.waitForTimeout(800)
      }
      lectures.fenetre = lectureDeLaFenetre(await visible(page.locator('.calendar-event-modal-container')))
      await capturer(page, 'fenetre', taille)
      await page.keyboard.press('Escape').catch(() => {})
    } else {
      const t = await toucherLaSeance(page, taille, 'Rejoindre le cours')
      lectures.fiche = t.fiche
      lectures.bouton = t.bouton
      await capturer(page, 'fiche', taille)
      if (t.ouverte && taille.nom === 'telephone') await lireLeChoix(page, taille, lectures)
      await nePasRejoindre(page)
    }
    await lireLeCalendrier(page, taille, lectures)
    return null
  } finally {
    await contexte.close()
  }
}

/** Toucher « Rejoindre le cours » : la fenêtre du choix, telle qu'elle est à cet instant. */
async function lireLeChoix(page, taille, lectures) {
  await toucher(taille, page.getByRole('button', { name: 'Rejoindre le cours' }).first())
  const carte = page.locator('.mode-choix__carte').first()
  if (!(await carte.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    lectures.choix = 'la fenêtre « Rejoindre le cours » ne s’ouvre pas'
    return
  }
  await page.waitForTimeout(600)
  const titre = page.locator('.mode-choix').getByText('Enregistrement de la séance').first()
  const bouton = page.locator('.mode-choix').getByRole('button', { name: 'Rejoindre le cours' }).first()
  lectures.choix = lectureDuChoix({ carte: await rectDe(carte), titre: await rectDe(titre), bouton: await rectDe(bouton) }, await vueDe(page))
  await capturer(page, 'choix', taille)
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES_861) {
    const lectures = {}
    let echec = null
    try {
      if (taille.nom === 'telephone') echec = await enseignant(navigateur, taille, lectures)
      const echecApprenant = await apprenant(navigateur, taille, lectures)
      echec = [echec, echecApprenant].filter(Boolean).join(' ; ') || null
    } catch (erreur) {
      echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
    }
    resultats.push({ taille: taille.nom, echec, lectures, constats: constater(taille.nom, lectures) })
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'emploi-du-temps-telephone.json'), JSON.stringify({ seance, attendus: CONSTATS_861, resultats }, null, 2))
const { markdown, vert } = resume861(resultats)
writeFileSync(join(sortie, 'emploi-du-temps-telephone.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

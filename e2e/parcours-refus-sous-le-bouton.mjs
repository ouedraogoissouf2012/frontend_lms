// #883 — un refus d'entrée en visio se lit SOUS le bouton qui l'a déclenché, jamais dans un toast, et la fenêtre de
// l'événement reste ouverte pour le montrer. L'enseignant 1, sur son emploi du temps (`/teacher/schedule`) :
// - grand écran (1920) : la grille du mois ; cliquer l'événement (son heure de début) ouvre sa fenêtre ; « Démarrer… »
//   y est cliqué : le démarrage (`start-visio`) est RÉEL, l'entrée (`join`) est COUPÉE une fois (LIMITE DÉCLARÉE :
//   une panne réseau simulée, `route.abort`). Attendus : la fenêtre toujours ouverte, le motif sous le bouton, dans la
//   fenêtre (`.modal-footer [role="alert"]`), aucun toast (`.toast-content`) ; #906 : le démarrage ayant réussi, la
//   fenêtre relit la séance, en direct : « Rejoindre la visio » y est proposé, plus aucun « Démarrer… » ;
// - téléphone (390) : la liste ; toucher la séance ouvre sa fiche (#861), « Démarrer le cours » avec l'entrée coupée.
//   Attendus : le motif sous le bouton (`.seance-details [role="alert"]`), aucun toast ; #906 : la fiche relit la
//   séance, en direct : « Rejoindre le cours » y est proposé, plus « Démarrer le cours ». Ce chemin passait déjà par le
//   composant DemarrerLaVisio avant #883 : il peut être VERT dans l'AVANT (déclaré), il garde le comportement.
// Captures en clair et en sombre, mêmes noms avant/après (`captures/refus-sous-le-bouton/refus_<taille>_<thème>.png`).
//
// Jitsi ne se joue pas : l'entrée est coupée avant la salle ; « Ne pas rejoindre » referme une reprise éventuelle.
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, les séances montées par e2e/refus-sous-le-bouton.php, la sortie.
// Sorties : refus-sous-le-bouton.json, refus-sous-le-bouton.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-refus-sous-le-bouton.mjs <jeu.json> <refus-sous-le-bouton-seances.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import {
  constater, constatsRefus, lectureDeLaFenetre, lectureDeLaFiche, lectureDeLaFicheRelue, lectureDeLaSeance,
  lectureDesToasts, lectureDuMotif, resumeRefus,
} from './refus-sous-le-bouton.mjs'

const [fichierJeu, fichierSeances, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeances || !sortie) {
  console.error('usage : parcours-refus-sous-le-bouton.mjs <jeu.json> <refus-sous-le-bouton-seances.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seances = JSON.parse(readFileSync(fichierSeances, 'utf8'))
const dossier = join(sortie, 'captures', 'refus-sous-le-bouton')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const FENETRE = '.calendar-event-modal-container'

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(dossier, `refus_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const texteDe = (cible) => cible.evaluate((e) => e.innerText).catch(() => '')
const visible = (locator) => locator.first().isVisible().catch(() => false)
const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const chemin = (motif) => (url) => motif.test(new URL(url).pathname)
const statutDe = (page, motif) => page.waitForResponse((r) => chemin(motif)(r.url()), { timeout: ATTENTE })
  .then((r) => r.status(), () => null)

/** Une panne réseau simulée, une fois (LIMITE DÉCLARÉE) : le refus se lit. */
const couper = (page, motif) => page.route((url) => chemin(motif)(url.href), (route) => route.abort('failed'), { times: 1 })

/** Sortir du choix du mode par le geste réel ; sans cela, la reprise (R8) le rouvrirait par-dessus l'écran suivant. */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await bouton.isVisible().catch(() => false)) await bouton.click()
  await attendreRendu(page)
}

/** Une page connectée, à la taille ; une reprise de participation (R8) proposée à l'arrivée est refusée. */
async function ouvrir(navigateur, taille, url) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.enseignant, process.env.E2E_MOT_DE_PASSE)
  if (!connecte) return { contexte, page, echec: `connexion refusée : ${alerte}` }
  await page.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  return { contexte, page, echec: null }
}

/** Le geste, l'entrée coupée : attendre la réponse RÉELLE du démarrage, puis laisser l'écran dire le refus. */
async function demarrerEntreeCoupee(page, bouton, id) {
  const start = statutDe(page, new RegExp(`/seances/${id}/start-visio$`))
  await couper(page, new RegExp(`/seances/${id}/join$`))
  await bouton.click()
  const statut = await start
  await page.waitForTimeout(1500)
  return statut
}

/** Les textes des toasts affichés à cet instant. */
const toastsDe = (page) => page.locator('.toast-content').allInnerTexts().catch(() => [])

/** Grand écran : la grille du mois, la fenêtre de l'événement, « Démarrer… » avec l'entrée coupée. */
async function grand(page, seance, lectures) {
  const evenement = page.locator('.calendrier-lms .event-item', { hasText: seance.debut }).first()
  if (!(await evenement.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    return `événement de ${seance.debut} absent de la grille du mois`
  }
  await evenement.click()
  const fenetre = page.locator(FENETRE).first()
  if (!(await fenetre.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    return 'cliquer l’événement n’ouvre pas sa fenêtre'
  }
  const bouton = fenetre.getByRole('button', { name: /^Démarrer/ }).first()
  if (!(await bouton.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    return `aucun bouton « Démarrer… » dans la fenêtre : ${(await texteDe(fenetre)).slice(0, 200)}`
  }
  const statut = await demarrerEntreeCoupee(page, bouton, seance.id)
  if (statut !== 200) return `le démarrage n’a pas visé la séance ${seance.id} ou a été refusé (start-visio ${statut ?? 'absent'})`
  lectures.toast = lectureDesToasts(await toastsDe(page))
  const ouverte = await visible(fenetre)
  lectures.fenetre = lectureDeLaFenetre(ouverte)
  // #906 : le démarrage a réussi ; la fenêtre doit relire la séance (en direct) et proposer « Rejoindre la visio ».
  await fenetre.getByRole('button', { name: 'Rejoindre la visio', exact: true }).first()
    .waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
  lectures.seance = lectureDeLaSeance(ouverte ? await fenetre.locator('.modal-footer button').allInnerTexts().catch(() => []) : [])
  const motif = fenetre.locator('.modal-footer [role="alert"]').first()
  lectures.motif = lectureDuMotif(ouverte && (await visible(motif)) ? await texteDe(motif) : '')
  return null
}

/** Téléphone : la liste, la fiche de la séance touchée, « Démarrer le cours » avec l'entrée coupée. */
async function telephone(page, seance, lectures) {
  const element = page.locator('.agenda-item', { hasText: seance.plage }).first()
  if (!(await element.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    return `séance ${seance.plage} absente de la liste`
  }
  await element.click()
  await page.waitForURL((u) => u.pathname === `/seances/${seance.id}`, { timeout: 8000 }).catch(() => {})
  lectures.fiche = lectureDeLaFiche(new URL(page.url()).pathname, seance.id)
  const bouton = page.getByRole('button', { name: 'Démarrer le cours' }).first()
  if (!(await bouton.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
    return '« Démarrer le cours » absent de la fiche de séance'
  }
  await bouton.scrollIntoViewIfNeeded()
  const statut = await demarrerEntreeCoupee(page, bouton, seance.id)
  if (statut !== 200) return `démarrage refusé (start-visio ${statut ?? 'absent'})`
  lectures.toast = lectureDesToasts(await toastsDe(page))
  // #906 : le démarrage a réussi ; la fiche doit relire la séance (en direct) et proposer « Rejoindre le cours ».
  await page.getByRole('button', { name: 'Rejoindre le cours' }).first()
    .waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
  lectures.seance = lectureDeLaFicheRelue(await page.locator('.seance-details button').allInnerTexts().catch(() => []))
  const motif = page.locator('.seance-details [role="alert"]').first()
  lectures.motif = lectureDuMotif((await visible(motif)) ? await texteDe(motif) : '')
  return null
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
    const { contexte, page, echec: connexion } = await ouvrir(navigateur, taille, '/teacher/schedule')
    try {
      echec = connexion ?? await (taille.nom === 'grand' ? grand : telephone)(page, seances[taille.nom], lectures)
      await capturerLesDeuxThemes(page, taille)
      await nePasRejoindre(page)
    } catch (erreur) {
      echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
      await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
    } finally {
      await contexte.close()
    }
    resultats.push({ taille: taille.nom, echec, lectures, constats: constater(constatsRefus(taille.nom), lectures) })
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'refus-sous-le-bouton.json'), JSON.stringify({ seances, resultats }, null, 2))
const { markdown, vert } = resumeRefus(resultats)
writeFileSync(join(sortie, 'refus-sous-le-bouton.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

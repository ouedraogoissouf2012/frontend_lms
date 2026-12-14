// #794 (remarque n° 11) — après « Créer la séance », la suite s'enchaîne dans la même fenêtre : la séance nommée, la case
// « Activer la visio maintenant » cochée, « Démarrer la visio » (activer, démarrer, entrer, en un clic) si l'heure le
// permet, sinon la phrase qui dit à partir de quand ; « Terminer » revient à la liste, la carte mise en évidence, et
// l'identifiant technique de la salle n'est plus affiché. Captures en clair et en sombre, grand écran et téléphone, sous
// les mêmes noms avant/après (`captures/suite/<étape>_<taille>_<thème>.png`).
//
// Le compte : l'enseignant 2 (Maths en classe 2), dont aucune autre étape ne crée de séance ; ses séances sont À VENIR,
// sur des créneaux distincts (aucun conflit d'horaire). « Démarrer la visio » se joue au grand écran seulement : il
// ouvre une vraie visio. LIMITE DÉCLARÉE : aucun serveur Jitsi en CI ; on juge les appels et la visio relue au serveur.
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, le dossier de sortie.
// Sorties : suite-creation.json, suite-creation.md, captures. Code de sortie 1 dès qu'un constat attendu manque.
//
// Usage : node e2e/parcours-suite-creation.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { lireApi } from './fonctionnels.mjs'
import { TAILLES } from './formulaires.mjs'
import { appel } from './gestes.mjs'
import { REPERE, constater, constatsSuite, lectureDuDemarrage, resumeSuite, saisieDans } from './suite-creation.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-suite-creation.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'suite')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
// Les créneaux (minutes depuis maintenant) : distincts par taille, sans chevauchement.
const CRENEAUX = Object.freeze({ grand: 180, telephone: 240 })
const DEMARRABLE = 10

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

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})

/**
 * « Nouvelle séance » rempli et envoyé : début à `dans` minutes, fin 30 min plus tard. Rend l'id créé et la fenêtre,
 * ou une raison d'échec.
 */
async function creer(page, titre, dans) {
  const maintenant = new Date(await page.evaluate(() => Date.now()))
  const decalage = await page.evaluate(() => new Date().getTimezoneOffset())
  await page.getByRole('button', { name: 'Nouvelle séance' }).first().click()
  const fenetre = page.locator('.modal-container').last()
  await fenetre.getByLabel('Matière', { exact: true }).selectOption(String(jeu.matieres[0]))
  await fenetre.getByLabel('Classe', { exact: true }).selectOption(String(jeu.classes[1]))
  await fenetre.getByLabel('Titre', { exact: true }).fill(titre)
  await fenetre.getByLabel('Début', { exact: true }).fill(saisieDans(maintenant, dans, decalage))
  await fenetre.getByLabel('Fin (facultative)', { exact: true }).fill(saisieDans(maintenant, dans + 30, decalage))
  const reponse = appel(page, 'POST', '/lms/seances')
  await fenetre.getByRole('button', { name: 'Créer la séance' }).click()
  const r = await reponse.catch(() => null)
  const id = r ? (await r.json().catch(() => null))?.data?.id : null
  if (!r || r.status() >= 400 || id == null) return { echec: `la création de « ${titre} » a échoué (HTTP ${r?.status() ?? 'aucune réponse'})` }
  await page.waitForTimeout(600)
  return { id, fenetre }
}

/** Ce que la fenêtre dit après la création : son texte, et l'état de la case (lue, pas supposée). */
async function lireLaFenetre(fenetre) {
  if (!(await fenetre.isVisible().catch(() => false))) return 'fenêtre fermée'
  const texte = (await fenetre.innerText().catch(() => '')).replace(/\s+/g, ' ')
  const caseActiver = fenetre.getByLabel('Activer la visio maintenant')
  const cochee = (await caseActiver.count()) > 0 && (await caseActiver.isChecked().catch(() => false))
  return `${texte}${cochee ? ' | case cochée' : ''}`
}

/** « Terminer » : la liste rechargée, la carte de la séance mise en évidence (lue au rendu). */
async function terminer(page, fenetre, id) {
  const bouton = fenetre.getByRole('button', { name: 'Terminer', exact: true })
  if (!(await bouton.isVisible().catch(() => false))) return { repere: '' }
  const activation = page.waitForResponse((r) => /\/seances\/\d+\/(activate|toggle)-visio$/.test(new URL(r.url()).pathname), { timeout: ATTENTE }).catch(() => null)
  await bouton.click()
  await activation
  await attendreRendu(page)
  const carte = page.locator(`.seance-card[data-seance-id="${id}"]`)
  await carte.waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
  await page.waitForTimeout(800)
  const marquee = await carte.evaluate((e) => e.classList.contains('seance-en-evidence')).catch(() => false)
  return { repere: `${marquee ? REPERE : 'carte sans repère'} | ${(await carte.innerText().catch(() => '')).replace(/\s+/g, ' ')}` }
}

/** « Démarrer la visio » : les trois appels, puis la visio relue au serveur. */
async function demarrer(page, fenetre, id) {
  const bouton = fenetre.getByRole('button', { name: 'Démarrer la visio' })
  if (!(await bouton.isVisible().catch(() => false))) return 'aucun bouton « Démarrer la visio »'
  const statut = (motif) => page.waitForResponse((r) => motif.test(new URL(r.url()).pathname), { timeout: ATTENTE })
    .then((r) => r.status(), () => null)
  const attendus = {
    activate: statut(new RegExp(`/seances/${id}/activate-visio$`)),
    start: statut(new RegExp(`/seances/${id}/start-visio$`)),
    join: statut(new RegExp(`/seances/${id}/join$`)),
  }
  await bouton.click()
  const statuts = { activate: await attendus.activate, start: await attendus.start, join: await attendus.join }
  const relu = await lireApi(page, `/lms/seances/${id}/details`)
  return lectureDuDemarrage(statuts, relu.corps?.data?.visio?.status ?? null)
}

/**
 * Sortir de la salle ouverte par « Démarrer la visio », par les gestes réels : « Ne pas rejoindre » si le choix du
 * mode est affiché, sinon « Quitter le cours » (puis « Quitter seulement » si la fenêtre de départ de #796 s'ouvre).
 * Sans cela, la participation reste active au serveur et, à la taille suivante, la reprise R8 (VisioRoom) propose
 * de la rejoindre par-dessus l'écran : le clic suivant est intercepté. Rend null, ou la raison d'un échec.
 */
async function quitterLaSalle(page) {
  const nePas = page.getByRole('button', { name: 'Ne pas rejoindre' })
  const quitter = page.getByRole('button', { name: 'Quitter le cours' })
  await nePas.or(quitter).first().waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
  if (await nePas.isVisible().catch(() => false)) await nePas.click()
  else if (await quitter.isVisible().catch(() => false)) {
    await quitter.click()
    const seul = page.getByRole('button', { name: 'Quitter seulement' })
    if (await seul.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) await seul.click()
  }
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  const active = (await lireApi(page, '/lms/visio/active')).corps?.data?.seance_id ?? null
  return active ? `la participation à la séance ${active} reste active après la sortie de la salle` : null
}

/** Une taille : connexion de l'enseignant 2, puis la séance « plus tard » ; au grand écran, la séance démarrable. */
async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const titre = `Suite ${taille.nom}, plus tard`
  const titreDemarrable = taille.nom === 'grand' ? 'Suite grand, maintenant' : null
  const constats = constatsSuite(titre, titreDemarrable)
  const lectures = {}
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.enseignant2, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return { echec: `connexion refusée : ${alerte}`, constats: constater(constats, lectures) }
    await page.goto(`${BASE}/teacher/seances`, { waitUntil: 'domcontentloaded' })
    await attendreRendu(page)

    const plusTard = await creer(page, titre, CRENEAUX[taille.nom])
    if (plusTard.echec) return { echec: plusTard.echec, constats: constater(constats, lectures) }
    lectures.suitePlusTard = await lireLaFenetre(plusTard.fenetre)
    await capturerLesDeuxThemes(page, 'suite-plus-tard', taille)
    Object.assign(lectures, await terminer(page, plusTard.fenetre, plusTard.id))
    lectures.liste = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ')
    await capturerLesDeuxThemes(page, 'liste-en-evidence', taille)

    if (titreDemarrable) {
      const maintenant = await creer(page, titreDemarrable, DEMARRABLE)
      if (maintenant.echec) return { echec: maintenant.echec, constats: constater(constats, lectures) }
      lectures.suiteDemarrable = await lireLaFenetre(maintenant.fenetre)
      await capturerLesDeuxThemes(page, 'suite-demarrable', taille)
      lectures.demarrage = await demarrer(page, maintenant.fenetre, maintenant.id)
      const sortie = await quitterLaSalle(page)
      if (sortie) return { echec: sortie, constats: constater(constats, lectures) }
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

writeFileSync(join(sortie, 'suite-creation.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumeSuite(resultats)
writeFileSync(join(sortie, 'suite-creation.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

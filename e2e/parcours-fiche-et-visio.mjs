// #871-b (recette du 22/12, SEA01, SEA04, SEA07, VIS02/VIS04, titre sur la carte) — la fiche de classe, le formulaire
// Nouvelle séance et la confirmation « Programmer en visio » disent la séance. La classe de la recette est montée par
// e2e/fiche-et-visio.php : un programme qui désigne un formateur, aucune grille hebdomadaire, un TP pour DEMAIN.
// L'administrateur, à 1920 puis à 390 :
// 1. la fiche de la classe (/classes/local/{id}) : l'onglet se nomme « Grille hebdomadaire » ; ouvert, il écrit « Aucune
//    grille hebdomadaire créée » ; la carte du TP (« Séances à venir ») porte son titre ;
// 2. « Séances » (/admin/seances), « Nouvelle séance » : la matière et la classe choisies, « Enseignant responsable »
//    nomme le formateur désigné ; le début à 10 h, « Fin prévue à 12 h (durée 2 h) ». La fenêtre est fermée sans créer ;
// 3. « Séances », la classe filtrée : « Activer Visio » du TP ouvre la confirmation, qui montre le titre, la classe, le
//    créneau, le responsable et qui pourra démarrer. Elle est ANNULÉE : aucune requête toggle-visio ne part.
// Captures `captures/fiche-et-visio/{fiche,fiche-onglet,fiche-carte,formulaire,confirmation}_<taille>.png`.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, la sortie de e2e/fiche-et-visio.php, le dossier de sortie.
// Sorties : fiche-et-visio.json, fiche-et-visio.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-fiche-et-visio.mjs <jeu.json> <fiche-et-visio-prepare.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { constater, resumeFicheEtVisio } from './fiche-et-visio.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-fiche-et-visio.mjs <jeu.json> <fiche-et-visio-prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'fiche-et-visio')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
// Une fenêtre s'ouvre en 0,3 s (opacité, échelle : Modal.vue) : capturée plus tôt, elle paraît translucide. Les
// transitions sont menées à leur fin avant chaque capture ; les constats, eux, lisent le DOM.
const CAPTURE = Object.freeze({ fullPage: true, animations: 'disabled' })
/** Capture d'un élément, s'il est là ; son absence est dite par les constats, pas par la capture. */
const capturerElement = (loc, nom) => loc.screenshot({ path: join(dossier, nom), animations: 'disabled', timeout: 5000 }).catch(() => {})

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const visible = (loc) => loc.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false)
const texteDe = async (loc) => ((await visible(loc)) ? (await loc.innerText()).replace(/\s+/g, ' ').trim() : null)
const estListe = (r) => r.request().method() === 'GET' && new URL(r.url()).pathname.endsWith('/lms/seances/upcoming')

/** 1. La fiche de la classe : le nom des onglets, l'onglet de la grille ouvert, le titre de la carte du TP. */
async function lireLaFiche(page, taille, lectures) {
  const seances = page.waitForResponse(estListe, { timeout: ATTENTE }).catch(() => null)
  await page.goto(`${BASE}/classes/local/${prepare.classe}`, { waitUntil: 'domcontentloaded' })
  await seances
  await attendreRendu(page)
  const onglets = page.locator('.tabs-nav button')
  await visible(onglets.first())
  lectures.ongletNom = (await onglets.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
  const grille = onglets.filter({ hasText: /Grille hebdomadaire|Planning/ }).first()
  if (await visible(grille)) {
    await grille.click()
    lectures.ongletVide = await texteDe(page.locator('.tabs-container .p-6'))
  }
  const carte = page.locator('.space-y-4 > div').filter({ hasText: prepare.matiere_libelle }).first()
  lectures.carteTitre = await texteDe(carte.locator('h3'))
  await page.screenshot({ path: join(dossier, `fiche_${taille.nom}.png`), ...CAPTURE })
  // La fiche défile dans son propre conteneur : à 390, la page entière s'arrête aux onglets. L'onglet ouvert et la
  // carte du TP sont donc capturés aussi un à un (amenés à l'écran par Playwright).
  await capturerElement(page.locator('.tabs-container').first(), `fiche-onglet_${taille.nom}.png`)
  await capturerElement(carte, `fiche-carte_${taille.nom}.png`)
}

/** 2. Nouvelle séance : le responsable proposé pour le couple, la fin prévue d'un début à 10 h. Rien n'est créé. */
async function lireLeFormulaire(page, taille, lectures) {
  const liste = page.waitForResponse(estListe, { timeout: ATTENTE }).catch(() => null)
  await page.goto(`${BASE}/admin/seances`, { waitUntil: 'domcontentloaded' })
  await liste
  await attendreRendu(page)
  await page.getByRole('button', { name: 'Nouvelle séance' }).first().click()
  const fenetre = page.locator('.modal-container').last()
  await fenetre.getByLabel('Matière', { exact: true }).selectOption(String(prepare.matiere))
  await fenetre.getByLabel('Classe', { exact: true }).selectOption(String(prepare.classe))
  const demain = await page.evaluate(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    const z = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T10:00`
  })
  await fenetre.getByLabel('Début', { exact: true }).fill(demain)
  await attendreRendu(page)
  const responsable = fenetre.locator('[data-test="responsable-prevu"]')
  await responsable.getByText(prepare.enseignant).waitFor({ timeout: ATTENTE }).catch(() => {})
  lectures.responsable = await texteDe(responsable)
  const champFin = fenetre.getByLabel('Fin (facultative)', { exact: true }).locator('xpath=..')
  lectures.finPrevue = await texteDe(champFin.locator('.form-hint').first())
  await page.screenshot({ path: join(dossier, `formulaire_${taille.nom}.png`), ...CAPTURE })
  await fenetre.getByRole('button', { name: 'Annuler' }).click()
}

/** 3. « Activer Visio » du TP : le texte de la confirmation, puis « Annuler » ; les toggle-visio partis sont comptés. */
async function lireLaConfirmation(page, taille, lectures) {
  let programmations = 0
  const compter = (requete) => {
    if (requete.method() === 'POST' && /\/toggle-visio$/.test(new URL(requete.url()).pathname)) programmations += 1
  }
  const classeFiltre = page.locator('.filters-card select').filter({ has: page.locator(`option[value="${prepare.classe}"]`) }).first()
  if (!(await visible(classeFiltre))) return
  const relue = page.waitForResponse(estListe, { timeout: ATTENTE }).catch(() => null)
  await classeFiltre.selectOption(String(prepare.classe))
  await relue
  await attendreRendu(page)
  const carte = page.locator('.seance-card').filter({ hasText: prepare.classe_libelle }).first()
  page.on('request', compter)
  await carte.getByRole('button', { name: /Activer Visio/ }).click()
  const dialogue = page.locator('.modal-container').last()
  await dialogue.getByText('Programmer en visio').first().waitFor({ timeout: ATTENTE }).catch(() => {})
  lectures.confirmation = await texteDe(dialogue)
  await page.screenshot({ path: join(dossier, `confirmation_${taille.nom}.png`), ...CAPTURE })
  await dialogue.getByRole('button', { name: 'Annuler' }).click()
  await attendreRendu(page)
  page.off('request', compter)
  lectures.annulee = programmations
}

async function parcourir(page, taille, lectures) {
  await page.setViewportSize({ width: taille.width, height: taille.height })
  await lireLaFiche(page, taille, lectures)
  await lireLeFormulaire(page, taille, lectures)
  await lireLaConfirmation(page, taille, lectures)
  return null
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const contexte = { titre: prepare.seance?.titre, classe: prepare.classe_libelle, enseignant: prepare.enseignant }
const navigateur = await chromium.launch()
const resultats = []
try {
  const page = await (await navigateur.newContext()).newPage()
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, process.env.E2E_MOT_DE_PASSE)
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
    resultats.push({ taille: taille.nom, echec, lectures, constats: constater(lectures, contexte) })
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'fiche-et-visio.json'), JSON.stringify({ prepare, resultats }, null, 2))
const { markdown, vert } = resumeFicheEtVisio(resultats)
writeFileSync(join(sortie, 'fiche-et-visio.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

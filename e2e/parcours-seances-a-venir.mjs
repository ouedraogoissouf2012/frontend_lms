// #871 (recette du 22/12, SEA02, SEA03, SEA05, VIS01) — les séances et les visios à venir se retrouvent. L'école du
// 22/12 est montée par e2e/seances-a-venir.php : une Période de formation « en cours », sa classe, un TP et une visio
// pour DEMAIN. L'administrateur, à 1920 puis à 390 :
// 1. « Séances » (/admin/seances) : la carte du TP paraît ; le filtre des dates s'ouvre sur « À venir », ses choix disent
//    « Aujourd'hui » et « N prochains jours » (le serveur lit d'aujourd'hui à aujourd'hui + N), les bornes affichées
//    sont celles de `meta` ; les deux filtres se nomment « Dates des séances » et « Période de formation » ;
// 2. la classe du TP choisie, il crée une séance dans une AUTRE classe : masquée par le filtre, elle s'ouvre par un lien ;
// 3. « Visioconférences » (/admin/visioconferences) : la carte de la visio paraît, mêmes choix et bornes ; « Détails »
//    ouvre la fiche de la séance, à la souris puis au clavier ; une recherche sans résultat propose « Voir les séances
//    à programmer en visio ».
// Captures `captures/seances-a-venir/{seances,creee,visio,vide}_<taille>.png`, mêmes noms avant/après.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, la sortie de e2e/seances-a-venir.php, le dossier de sortie.
// Sorties : seances-a-venir.json, seances-a-venir.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-seances-a-venir.mjs <jeu.json> <seances-a-venir-prepare.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { constater, resumeSeancesAVenir } from './seances-a-venir.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-seances-a-venir.mjs <jeu.json> <seances-a-venir-prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'seances-a-venir')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const HEURE_CREEE = Object.freeze({ grand: 16, telephone: 17 })

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const visible = (loc) => loc.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false)
const estListe = (r) => r.request().method() === 'GET' && new URL(r.url()).pathname.endsWith('/lms/seances/upcoming')

/** Ouvre la page et rend le `meta` de la liste lue par le serveur (null si rien n'est lu). */
async function ouvrir(page, chemin) {
  const liste = page.waitForResponse(estListe, { timeout: ATTENTE }).catch(() => null)
  await page.goto(`${BASE}${chemin}`, { waitUntil: 'domcontentloaded' })
  const r = await liste
  await attendreRendu(page)
  return r ? (await r.json().catch(() => null))?.meta ?? null : null
}

/** Le filtre des dates (le premier de la barre) : le choix sélectionné et tous les choix. */
async function lireLeFiltreDesDates(page) {
  const select = page.locator('.filters-card select').first()
  if (!(await visible(select))) return { choix: null, options: [] }
  return select.evaluate((s) => ({
    choix: s.options[s.selectedIndex]?.text.trim() ?? null,
    options: [...s.options].map((o) => o.text.trim()),
  }))
}

/** Les bornes de `meta`, formatées par le navigateur, et le texte de la barre de filtres où les lire. */
async function lireLesBornes(page, meta) {
  const attendus = await page.evaluate((m) => [m?.date_debut, m?.date_fin].map((d) => (d
    ? new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
    : null)), meta)
  const texte = (await page.locator('.filters-card').first().innerText().catch(() => '')).replace(/\s+/g, ' ')
  return { attendus, texte }
}

/** Le chemin ouvert après un geste sur « Détails » (la fiche, ou la page restée telle quelle). */
async function cheminApres(page, geste) {
  await geste()
  await page.waitForURL(/\/seances\/\d+$/, { timeout: 5000 }).catch(() => {})
  return new URL(page.url()).pathname
}

/** « Nouvelle séance » dans la classe 2 (Maths), demain : la classe du TP étant filtrée, la séance créée est masquée. */
async function creerMasquee(page, taille) {
  const classeFiltre = page.locator('.filters-card select').filter({ has: page.locator(`option[value="${prepare.classe}"]`) }).first()
  if (!(await visible(classeFiltre))) return 'filtre de classe absent'
  const relue = page.waitForResponse(estListe, { timeout: ATTENTE }).catch(() => null)
  await classeFiltre.selectOption(String(prepare.classe))
  await relue
  await attendreRendu(page)
  const debut = await page.evaluate((h) => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    const z = (n) => String(n).padStart(2, '0')
    return [`${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(h)}:00`, `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(h)}:45`]
  }, HEURE_CREEE[taille.nom])
  await page.getByRole('button', { name: 'Nouvelle séance' }).first().click()
  const fenetre = page.locator('.modal-container').last()
  await fenetre.getByLabel('Matière', { exact: true }).selectOption(String(jeu.matieres[0]))
  await fenetre.getByLabel('Classe', { exact: true }).selectOption(String(jeu.classes[1]))
  await fenetre.getByLabel('Titre', { exact: true }).fill(`Creee masquee E2E ${taille.nom}`)
  await fenetre.getByLabel('Début', { exact: true }).fill(debut[0])
  await fenetre.getByLabel('Fin (facultative)', { exact: true }).fill(debut[1])
  const creation = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/lms/seances'), { timeout: ATTENTE }).catch(() => null)
  await fenetre.getByRole('button', { name: 'Créer la séance' }).click()
  const r = await creation
  const id = r ? (await r.json().catch(() => null))?.data?.id : null
  if (!r || r.status() >= 400 || id == null) return { echec: `la création a échoué (HTTP ${r?.status() ?? 'aucune réponse'})` }
  const terminer = fenetre.getByRole('button', { name: 'Terminer', exact: true })
  if (await visible(terminer)) await terminer.click()
  await attendreRendu(page)
  await page.waitForTimeout(800)
  return { id }
}

async function parcourir(page, taille, lectures, contexte) {
  await page.setViewportSize({ width: taille.width, height: taille.height })

  // 1. Séances
  const metaSeances = await ouvrir(page, '/admin/seances')
  const carteTp = page.locator(`.seance-card[data-seance-id="${prepare.seances.tp.id}"]`)
  lectures.seancesCarte = (await visible(carteTp)) ? 'visible'
    : `absente : ${(await page.locator('.empty-state').first().innerText().catch(() => '')).replace(/\s+/g, ' ') || 'aucune carte'}`
  const dates = await lireLeFiltreDesDates(page)
  lectures.seancesChoix = dates.choix
  lectures.seancesOptions = dates.options
  lectures.seancesBornes = await lireLesBornes(page, metaSeances)
  lectures.seancesNoms = (await page.locator('.filter-label, .filtre-periode-libelle').allInnerTexts().catch(() => [])).map((t) => t.trim())
  await page.screenshot({ path: join(dossier, `seances_${taille.nom}.png`), fullPage: true })

  // 2. La séance créée, masquée par le filtre de classe
  // Une création qui échoue (fenêtre, champ) est ROUGE pour ce constat seul : la suite reste lue.
  const creee = await creerMasquee(page, taille).catch((erreur) => `erreur de la création : ${journalDeLErreur(erreur)}`)
  if (typeof creee === 'string' || creee.echec) {
    lectures.creeeMasquee = typeof creee === 'string' ? creee : creee.echec
  } else {
    contexte.creee = creee.id
    const lien = page.getByRole('link', { name: 'Ouvrir la séance' }).first()
    lectures.creeeMasquee = (await visible(lien)) ? await lien.getAttribute('href') : 'aucun lien « Ouvrir la séance »'
  }
  await page.screenshot({ path: join(dossier, `creee_${taille.nom}.png`), fullPage: true })

  // 3. Visioconférences
  const metaVisio = await ouvrir(page, '/admin/visioconferences')
  const carteVisio = () => page.locator('.visio-card', { hasText: 'Programmation A E2E' }).first()
  lectures.visioCarte = (await visible(carteVisio())) ? 'visible' : 'absente'
  const datesVisio = await lireLeFiltreDesDates(page)
  lectures.visioOptions = datesVisio.options
  lectures.visioBornes = await lireLesBornes(page, metaVisio)
  await page.screenshot({ path: join(dossier, `visio_${taille.nom}.png`), fullPage: true })
  if (lectures.visioCarte === 'visible') {
    const details = () => carteVisio().locator('a, button', { hasText: 'Détails' }).first()
    lectures.detailsSouris = await cheminApres(page, () => details().click())
    await ouvrir(page, '/admin/visioconferences')
    if (await visible(carteVisio())) {
      await details().focus()
      lectures.detailsClavier = await cheminApres(page, () => page.keyboard.press('Enter'))
    }
    await ouvrir(page, '/admin/visioconferences')
  }

  // 4. La liste vide
  await page.locator('.filters-card input').first().fill('zzz aucune visio E2E')
  await page.waitForTimeout(400)
  const versSeances = page.getByRole('link', { name: 'Voir les séances à programmer en visio' }).first()
  lectures.visioVide = (await visible(versSeances)) ? await versSeances.getAttribute('href') : 'aucun lien'
  await page.screenshot({ path: join(dossier, `vide_${taille.nom}.png`), fullPage: true })
  return null
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  const contexteNavigateur = await navigateur.newContext()
  const page = await contexteNavigateur.newPage()
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, process.env.E2E_MOT_DE_PASSE)
  for (const taille of TAILLES) {
    const lectures = {}
    const contexte = { visio: prepare.seances.visio.id, creee: null }
    let echec = connecte ? null : `connexion refusée : ${alerte}`
    if (!echec) {
      try {
        echec = await parcourir(page, taille, lectures, contexte)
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

writeFileSync(join(sortie, 'seances-a-venir.json'), JSON.stringify({ prepare, resultats }, null, 2))
const { markdown, vert } = resumeSeancesAVenir(resultats)
writeFileSync(join(sortie, 'seances-a-venir.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

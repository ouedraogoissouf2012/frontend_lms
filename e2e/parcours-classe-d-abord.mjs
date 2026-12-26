// #871-c (recette du 22/12, SEA06) — Nouvelle séance commence par la classe ; « Sans classe » n'est qu'un choix
// explicite. Sur le jeu de e2e/ecole-lms.ps1 (« 6e A E2E » enseigne les Mathématiques et le Français, « 5e B E2E » la
// SVT et les Mathématiques), l'administrateur ouvre « Nouvelle séance » sur « Séances », à 1920 puis à 390 :
// 1. à l'ouverture : l'ordre des champs, la classe active, l'option choisie d'office ;
// 2. une matière, un titre et un début, AUCUNE classe choisie, puis « Créer la séance » : le refus sous la classe ;
// 3. la première classe du jeu : les matières offertes, comparées au catalogue rendu par le serveur
//    (`GET /proxy/matieres`, cartes `lms_local`) ;
// 4. « Sans classe » choisi : les matières offertes, et ce que dit « Enseignant responsable ».
// La fenêtre est fermée par « Annuler ». Toute requête `POST …/lms/seances` est comptée et COUPÉE : rien n'est créé,
// même par un écran qui enverrait la séance sans classe jamais choisie.
// Captures `captures/classe-d-abord/{ouverture,refus,classe-choisie,sans-classe}_<taille>.png`, mêmes noms avant/après.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, le dossier de sortie.
// Sorties : classe-d-abord.json, classe-d-abord.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-classe-d-abord.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { constater, resumeClasseDAbord } from './classe-d-abord.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-classe-d-abord.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'classe-d-abord')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const COURT = 5000
// Une fenêtre s'ouvre en 0,3 s (opacité, échelle : Modal.vue) : capturée plus tôt, elle paraît translucide. Les
// transitions sont menées à leur fin avant chaque capture ; les constats, eux, lisent le DOM.
const CAPTURE = Object.freeze({ fullPage: true, animations: 'disabled' })

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const visible = (loc, timeout = ATTENTE) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false)
const texteDe = async (loc, timeout = ATTENTE) => ((await visible(loc, timeout)) ? (await loc.innerText()).replace(/\s+/g, ' ').trim() : null)
const chemin = (url) => new URL(url).pathname
const estCatalogue = (r) => r.request().method() === 'GET' && chemin(r.url()).endsWith('/proxy/matieres')
const choisir = (select, valeur) => select.selectOption(String(valeur), { timeout: COURT }).then(() => true, () => false)
const valeursOffertes = (select) => select.evaluate((s) => [...s.options].map((o) => o.value).filter((v) => /^\d+$/.test(v)).map(Number))

/** Les cartes locales du catalogue rendu par le serveur, ou null. */
async function catalogueDe(reponse) {
  const corps = reponse ? await reponse.json().catch(() => null) : null
  const cartes = Array.isArray(corps?.data) ? corps.data : null
  return cartes ? cartes.filter((m) => m?.source === 'lms_local').map((m) => ({ id: m.id, classes: (m.classes ?? []).map((c) => ({ id: c.id })) })) : null
}

async function ouvrirLeFormulaire(page) {
  const catalogue = page.waitForResponse(estCatalogue, { timeout: ATTENTE }).catch(() => null)
  await page.goto(`${BASE}/admin/seances`, { waitUntil: 'domcontentloaded' })
  const cartes = await catalogueDe(await catalogue)
  await attendreRendu(page)
  await page.getByRole('button', { name: 'Nouvelle séance' }).first().click()
  const fenetre = page.locator('.modal-container').last()
  await visible(fenetre.getByLabel('Classe', { exact: true }))
  return { fenetre, cartes }
}

/** 1 et 2 : l'ouverture, puis « Créer la séance » sans classe choisie. */
async function lireOuvertureEtRefus(page, fenetre, taille, lectures) {
  const classe = fenetre.getByLabel('Classe', { exact: true })
  lectures.ordre = (await fenetre.locator('.form-champ .form-label').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
  lectures.classeActive = await classe.isEnabled()
  lectures.classeParDefaut = await classe.evaluate((s) => s.selectedOptions[0]?.text.replace(/\s+/g, ' ').trim() ?? null)
  await page.screenshot({ path: join(dossier, `ouverture_${taille.nom}.png`), ...CAPTURE })

  await choisir(fenetre.getByLabel('Matière', { exact: true }), jeu.matieres[0])
  await fenetre.getByLabel('Titre', { exact: true }).fill('Séance SEA06 E2E')
  const demain = await page.evaluate(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    const z = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T10:00`
  })
  await fenetre.getByLabel('Début', { exact: true }).fill(demain)
  await fenetre.getByRole('button', { name: 'Créer la séance' }).click()
  await attendreRendu(page)
  lectures.refus = await texteDe(classe.locator('xpath=..').locator('.field-error'), COURT)
  await page.screenshot({ path: join(dossier, `refus_${taille.nom}.png`), ...CAPTURE })
}

/** 3 et 4 : la première classe du jeu, puis « Sans classe » ; les matières offertes après chaque choix. */
async function lireLesChoix(page, fenetre, cartes, taille, lectures) {
  const classe = fenetre.getByLabel('Classe', { exact: true })
  const matiere = fenetre.getByLabel('Matière', { exact: true })
  if (await choisir(classe, jeu.classes[0])) {
    lectures.matieresDeLaClasse = { classe: Number(jeu.classes[0]), offertes: await valeursOffertes(matiere), catalogue: cartes }
  }
  await page.screenshot({ path: join(dossier, `classe-choisie_${taille.nom}.png`), ...CAPTURE })
  if (await choisir(classe, 'sans-classe')) {
    await attendreRendu(page)
    const responsable = await texteDe(fenetre.locator('[data-test="responsable-prevu"]'), COURT)
    lectures.sansClasse = { offertes: await valeursOffertes(matiere), catalogue: cartes, responsable }
  }
  await page.screenshot({ path: join(dossier, `sans-classe_${taille.nom}.png`), ...CAPTURE })
  await fenetre.getByRole('button', { name: 'Annuler' }).click()
}

async function parcourir(page, taille, lectures, compteur) {
  await page.setViewportSize({ width: taille.width, height: taille.height })
  const avant = compteur.envois
  const { fenetre, cartes } = await ouvrirLeFormulaire(page)
  await lireOuvertureEtRefus(page, fenetre, taille, lectures)
  await lireLesChoix(page, fenetre, cartes, taille, lectures)
  lectures.envois = compteur.envois - avant
  return cartes ? null : 'catalogue des matières (`GET /proxy/matieres`) non lu'
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  const page = await (await navigateur.newContext()).newPage()
  // Aucune séance n'est créée : toute requête de création est comptée, puis coupée avant le serveur.
  const compteur = { envois: 0 }
  await page.route((url) => chemin(url.href).endsWith('/lms/seances'), (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    compteur.envois += 1
    return route.abort()
  })
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, process.env.E2E_MOT_DE_PASSE)
  for (const taille of TAILLES) {
    const lectures = {}
    let echec = connecte ? null : `connexion refusée : ${alerte}`
    if (!echec) {
      try {
        echec = await parcourir(page, taille, lectures, compteur)
      } catch (erreur) {
        echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
        await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
      }
    }
    resultats.push({ taille: taille.nom, echec, lectures, constats: constater(lectures) })
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'classe-d-abord.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumeClasseDAbord(resultats)
writeFileSync(join(sortie, 'classe-d-abord.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

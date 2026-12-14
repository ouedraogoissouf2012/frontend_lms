// #786 (remarque n° 8) — la page des matières au rendu. L'admin de l'école LMS (catalogue local) ouvre /admin/matieres,
// lit la page au chargement, ouvre « Nouvelle matière », lit le formulaire, crée une matière FICTIVE (libellé unique)
// et lit la réussite et la ligne créée. Grand écran et téléphone, en clair et en sombre, mêmes noms avant/après :
// `captures/matieres/<étape>_<taille>_<thème>.png`.
//
// Avant #786, le formulaire est déplié au chargement et le bouton n'existe pas : le parcours le CONSTATE (rouge) et
// capture la page telle quelle, pour la comparaison.
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, le dossier de sortie. Sorties : page-matieres.json, page-matieres.md,
// captures. Code de sortie 1 dès qu'un constat attendu manque.
//
// Usage : node e2e/parcours-page-matieres.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { NOUVELLE, constater, constatsPage, enCapitales, resumePage } from './page-matieres.mjs'
import { capturerLaListe, mesurerCartes } from './cartes-au-telephone.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-page-matieres.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'matieres')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const FORM = 'form.matiere-creation'

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`), fullPage: true })
  }
  await basculer(page, false)
}

/** Les en-têtes TELS QUE RENDUS (`innerText` applique `text-transform`). */
const entetes = (page) => page.locator('.modern-table th').allInnerTexts().catch(() => [])

/** Coefficient et Crédit sur la même ligne : même ordonnée au rendu. */
async function coteACote(page) {
  const [a, b] = await Promise.all(['coefficient', 'credit'].map((n) => page.locator(`${FORM} [data-champ="${n}"]`).boundingBox()))
  return Boolean(a && b) && Math.abs(a.y - b.y) < 4
}

async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const constats = constatsPage(taille.nom)
  const lectures = {}
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return { echec: `connexion refusée : ${alerte}`, constats: constater(constats, lectures) }
    await page.goto(`${BASE}/admin/matieres`, { waitUntil: 'domcontentloaded' })
    await page.locator('.modern-table, .empty-state').first().waitFor({ timeout: ATTENTE }).catch(() => {})
    const bouton = page.getByRole('button', { name: NOUVELLE, exact: true })
    // L'actualisation, par son nom accessible (avant #786 : son `title`, « Actualiser les données »).
    const actualiser = page.getByRole('button', { name: /^Actualiser/ }).first()
    const [boiteNouvelle, boiteActualiser] = await Promise.all([bouton, actualiser].map((b) => b.boundingBox().catch(() => null)))
    lectures.liste = {
      formulaireVisible: await page.locator(FORM).isVisible(),
      bouton: await bouton.isVisible(),
      largeurActualiser: boiteActualiser ? Math.round(boiteActualiser.width) : null,
      memeLigne: Boolean(boiteNouvelle && boiteActualiser)
        && Math.abs((boiteNouvelle.y + boiteNouvelle.height / 2) - (boiteActualiser.y + boiteActualiser.height / 2)) < 4,
    }
    lectures.tableau = { capitales: enCapitales(await entetes(page)) }
    await capturerLesDeuxThemes(page, 'liste', taille)

    if (lectures.liste.bouton) {
      await bouton.click()
      await page.locator(FORM).waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
    }
    const form = page.locator(FORM)
    if (!(await form.isVisible())) return { echec: 'aucun formulaire « Nouvelle matière » visible', constats: constater(constats, lectures) }
    lectures.formulaire = { aides: (await form.innerText()).replace(/\s+/g, ' '), coteACote: await coteACote(page) }
    await capturerLesDeuxThemes(page, 'formulaire', taille)

    const libelle = `Matiere E2E 786 ${taille.nom} ${Date.now().toString(36)}`
    await form.locator('[data-champ="libelle"]').fill(libelle)
    const reponse = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/matieres'), { timeout: ATTENTE })
    await form.locator('button[type="submit"]').click()
    const statut = (await reponse.catch(() => null))?.status() ?? null
    if (statut !== 201) return { echec: `POST /matieres rend ${statut ?? 'aucune réponse'}, 201 attendu`, constats: constater(constats, lectures) }
    const annonce = form.locator('[role="status"]')
    await annonce.filter({ hasText: libelle }).waitFor({ timeout: ATTENTE }).catch(() => {})
    const ligne = page.locator('tbody tr', { hasText: libelle }).first()
    await ligne.waitFor({ timeout: ATTENTE }).catch(() => {})
    lectures.creee = {
      annonce: await annonce.innerText().catch(() => ''),
      ligneEnEvidence: await ligne.evaluate((el) => el.classList.contains('ligne-en-evidence')).catch(() => false),
    }
    // #786 (2e partie) : la carte de la matière créée, AVANT tout défilement ; « Modifier » doit tenir dans l'écran.
    lectures.cartes = await mesurerCartes(page, { tableau: '.modern-table', cibles: [ligne.locator('[data-test="modifier-matiere"]')] })
    await ligne.scrollIntoViewIfNeeded().catch(() => {})
    await capturerLesDeuxThemes(page, 'creee', taille)
    await capturerLaListe(page, '.modern-table-container', (theme) => join(dossier, `liste-cartes_${taille.nom}_${theme}.png`))
    return { echec: null, constats: constater(constats, lectures) }
  } finally {
    await contexte.close()
  }
}

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    let resultat
    try {
      resultat = { taille: taille.nom, ...(await parcourir(navigateur, taille)) }
    } catch (erreur) {
      resultat = { taille: taille.nom, echec: `erreur du parcours : ${String(erreur?.message ?? erreur).split('\n')[0]}`, constats: [] }
    }
    resultats.push(resultat)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'page-matieres.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumePage(resultats)
writeFileSync(join(sortie, 'page-matieres.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

// #870 (recette du 22/12, ENS09 à ENS12, T38) — l'onglet Matières de la fiche de classe, au rendu. L'admin de l'école
// LMS, à 1920 puis à 390, sur SA classe vide du jeu (e2e/onglet-matieres.php, une par taille) :
//   1. la liste vide le dit, « Matières (0) » et « Ajouter des matières » ; un seul fil d'Ariane ;
//   2. « Ajouter des matières » : la première matière proposée, avec le premier enseignant, est ajoutée (POST 201) ;
//      elle n'est plus proposée ; « Matières (1) » ;
//   3. la liste : Matière, Enseignant, Actions ; « Changer d'enseignant » nomme l'actuel, puis l'ancien et le nouveau,
//      et « Annuler » n'écrit rien et garde la ligne ;
//   4. « Retirer de cette classe » dit ses effets et retire la matière (DELETE 200) : « Matières (0) » ;
//   5. sur la 6e A du jeu, « Retirer de cette classe » de Mathématiques, employée par des leçons : 409, dit, et la
//      ligne reste (rien n'est retiré).
// Captures clair et sombre, mêmes noms avant/après : `captures/onglet-matieres/<étape>_<taille>_<thème>.png`.
//
// Usage : node e2e/parcours-onglet-matieres.mjs <jeu.json> <onglet-matieres.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { appel, bouton } from './gestes.mjs'
import { AJOUTER, AJOUTER_UNE, CHANGER, RETIRER, constater, constatsOnglet, filUnique, resumeOnglet } from './onglet-matieres.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-onglet-matieres.mjs <jeu.json> <onglet-matieres.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const MATIERE_EMPLOYEE = 'Mathematiques E2E'
const dossier = join(sortie, 'captures', 'onglet-matieres')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturer(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`), fullPage: true })
  }
  await basculer(page, false)
}

async function ouvrirLaClasse(page, id) {
  await page.goto(`${BASE}/classes/local/${id}`, { waitUntil: 'domcontentloaded' })
  await page.locator('.tabs-container').waitFor({ timeout: ATTENTE }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
}

const titre = (page) => page.locator('.programme-titre').innerText().catch(() => '')
const ligne = (page, nom) => page.locator('tbody tr', { hasText: nom }).first()
const options = (dialogue) => dialogue.locator('[data-champ="matiere"] option:not([disabled])').allInnerTexts()

async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const lectures = {}
  const ecritures = []
  page.on('request', (r) => { if (['PATCH', 'DELETE', 'POST'].includes(r.method()) && /\/api\/classes\//.test(r.url())) ecritures.push(r.method()) })
  const fin = (echec) => ({ echec, lectures })
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return fin(`connexion refusée : ${alerte}`)
    const vide = prepare.vides[taille.nom]
    await ouvrirLaClasse(page, vide.id)
    lectures.vide = {
      texte: await page.locator('.tabs-container').innerText().catch(() => ''),
      titre: await titre(page),
      bouton: await page.getByRole('button', { name: AJOUTER, exact: true }).isVisible().catch(() => false),
      filUnique: filUnique({
        barre: await page.locator('nav[aria-label="Fil d’Ariane"]').first().innerText().catch(() => ''),
        barreVisible: await page.locator('nav[aria-label="Fil d’Ariane"]').first().isVisible().catch(() => false),
        entete: await page.locator('.header-card').first().innerText().catch(() => ''),
      }),
    }
    await capturer(page, 'vide', taille)
    if (!lectures.vide.bouton) return fin('aucun bouton « Ajouter des matières » sur la classe vide')

    await page.getByRole('button', { name: AJOUTER, exact: true }).click()
    const ajout = page.getByRole('dialog', { name: AJOUTER, exact: true })
    await ajout.locator('[data-champ="matiere"] option:not([disabled])').first().waitFor({ state: 'attached', timeout: ATTENTE })
    const matiere = (await options(ajout))[0]
    await ajout.locator('[data-champ="matiere"]').selectOption({ label: matiere })
    await ajout.locator('[data-champ="enseignant"]').selectOption({ index: 1 })
    const post = appel(page, 'POST', /\/api\/classes\/\d+\/matieres$/)
    await bouton(ajout, AJOUTER_UNE).click()
    lectures.ajout = { statut: (await post.catch(() => null))?.status() ?? null }
    await ligne(page, matiere).waitFor({ timeout: ATTENTE }).catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    lectures.ajout.offerte = (await options(ajout)).includes(matiere)
    await capturer(page, 'ajout', taille)
    // « Fermer » nomme aussi la croix de la fenêtre : le bouton du formulaire, par son repère.
    await ajout.locator('[data-test="fermer-ajout"]').click()
    lectures.ajout.titre = await titre(page)

    lectures.liste = {
      // Le texte, pas son rendu : la classe `uppercase` des en-têtes ne change pas leur contenu.
      entetes: (await page.locator('.tabs-container thead th').allTextContents()).map((t) => t.trim()).join(' | '),
      actions: (await ligne(page, matiere).getByRole('button', { name: CHANGER, exact: true }).isVisible().catch(() => false))
        && (await ligne(page, matiere).getByRole('button', { name: RETIRER, exact: true }).isVisible().catch(() => false)),
      // La page défile dans `.content-area` (DashboardLayout), pas dans le document : les deux sont mesurés.
      debordePage: await page.evaluate(() => [document.querySelector('.content-area'), document.documentElement]
        .some((z) => z && z.scrollWidth > z.clientWidth + 1)),
    }
    await capturer(page, 'liste', taille)

    const lignesAvant = await page.locator('tbody tr').count()
    await ligne(page, matiere).getByRole('button', { name: CHANGER, exact: true }).click()
    const changement = page.getByRole('dialog', { name: `${CHANGER} : ${matiere}`, exact: true })
    await changement.waitFor({ timeout: ATTENTE })
    const actuel = await changement.locator('[data-test="enseignant-actuel"]').innerText()
    await changement.locator('[data-champ="nouvel-enseignant"]').selectOption({ index: 1 })
    const nouveau = (await changement.locator('[data-champ="nouvel-enseignant"] option:checked').innerText()).trim()
    const recap = await changement.locator('[data-test="recapitulatif"]').innerText().catch(() => '')
    const avant = ecritures.length
    await capturer(page, 'changement', taille)
    await bouton(changement, 'Annuler').click()
    await changement.waitFor({ state: 'hidden', timeout: ATTENTE }).catch(() => {})
    const ancien = actuel.replace('Enseignant actuel : ', '').trim()
    lectures.changement = {
      actuel,
      recap: recap.includes(ancien) && recap.includes(nouveau),
      ecritures: ecritures.length - avant,
      lignesGardees: (await page.locator('tbody tr').count()) === lignesAvant && (await ligne(page, matiere).isVisible()),
    }

    await ligne(page, matiere).getByRole('button', { name: RETIRER, exact: true }).click()
    const retrait = page.getByRole('dialog', { name: `${RETIRER} : ${matiere}`, exact: true })
    await retrait.waitFor({ timeout: ATTENTE })
    lectures.retrait = { effets: (await retrait.locator('[data-test="effets-du-retrait"]').innerText()).replace(/\s+/g, ' ') }
    await capturer(page, 'retrait', taille)
    const suppression = appel(page, 'DELETE', /\/api\/classes\/\d+\/matieres\/\d+$/)
    await bouton(retrait, RETIRER).click()
    lectures.retrait.statut = (await suppression.catch(() => null))?.status() ?? null
    // La fiche se relit APRÈS la réponse : le titre attendu est attendu (borné), puis lu tel quel.
    await page.locator('.programme-titre', { hasText: 'Matières (0)' }).waitFor({ timeout: ATTENTE }).catch(() => {})
    lectures.retrait.titre = await titre(page)

    await ouvrirLaClasse(page, jeu.classes[0])
    await ligne(page, MATIERE_EMPLOYEE).getByRole('button', { name: RETIRER, exact: true }).click()
    const refus = page.getByRole('dialog', { name: `${RETIRER} : ${MATIERE_EMPLOYEE}`, exact: true })
    await refus.waitFor({ timeout: ATTENTE })
    const refuse = appel(page, 'DELETE', /\/api\/classes\/\d+\/matieres\/\d+$/)
    await bouton(refus, RETIRER).click()
    lectures.refus = { statut: (await refuse.catch(() => null))?.status() ?? null }
    await refus.locator('[role="alert"]').filter({ hasText: /\S/ }).waitFor({ timeout: ATTENTE }).catch(() => {})
    lectures.refus.alerte = await refus.locator('[role="alert"]').innerText().catch(() => '')
    await capturer(page, 'refus', taille)
    await bouton(refus, 'Annuler').click()
    lectures.refus.ligneRestee = await ligne(page, MATIERE_EMPLOYEE).isVisible().catch(() => false)
    return fin(null)
  } catch (erreur) {
    // Un échec du parcours se VOIT : l'écran au moment de l'erreur, sous un nom fixe.
    await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
    throw erreur
  } finally {
    await contexte.close()
  }
}

/** L'erreur et son journal Playwright : la première ligne seule ne dit ni quel élément ni pourquoi. */
const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    try {
      const { echec, lectures } = await parcourir(navigateur, taille)
      resultats.push({ taille: taille.nom, echec, constats: constater(constatsOnglet(), lectures) })
    } catch (erreur) {
      resultats.push({ taille: taille.nom, echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] })
    }
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'onglet-matieres.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumeOnglet(resultats)
writeFileSync(join(sortie, 'onglet-matieres.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

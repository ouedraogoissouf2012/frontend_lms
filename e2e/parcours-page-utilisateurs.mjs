// #787 (remarque n° 9) — la page des utilisateurs au rendu. L'admin de l'école LMS ouvre /admin/users, lit la page au
// chargement (le total des comptes contre les lignes de la liste), ouvre « Nouvel utilisateur », choisit « Enseignant »,
// lit le formulaire, crée un enseignant FICTIF (courriel unique), puis lit la réussite, la ligne mise en évidence et
// l'étape suivante. Grand écran et téléphone, clair et sombre, mêmes noms avant/après :
// `captures/utilisateurs/<étape>_<taille>_<thème>.png`.
//
// Avant #787, le formulaire est déplié au chargement et le bouton n'existe pas : le parcours le CONSTATE (rouge) et
// capture la page telle quelle, pour la comparaison.
//
// Usage : node e2e/parcours-page-utilisateurs.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { OUVRIR, constater, constatsPage, resumePage, totalConcorde } from './page-utilisateurs.mjs'
import { capturerLaListe, dansLEcran, mesurerCartes } from './cartes-au-telephone.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-page-utilisateurs.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'utilisateurs')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const FORM = 'form.compte-creation'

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

/** Le nombre de lignes de la liste entière : le pied de pagination s'il existe, sinon les lignes de l'unique page. */
async function lignesDeLaListe(page) {
  const pied = page.locator('.page-total')
  if (await pied.isVisible().catch(() => false)) return Number((await pied.innerText()).replace(/\D/g, ''))
  return page.locator('tr.user-row').count()
}

async function coteACote(page) {
  const [a, b] = await Promise.all(['nom', 'courriel'].map((n) => page.locator(`${FORM} [data-champ="${n}"]`).boundingBox()))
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
    await page.goto(`${BASE}/admin/users`, { waitUntil: 'domcontentloaded' })
    await page.locator('tr.user-row, .empty-state').first().waitFor({ timeout: ATTENTE }).catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    const bouton = page.getByRole('button', { name: OUVRIR, exact: true })
    const total = await page.locator('.stat-value').first().innerText().catch(() => '')
    // Au téléphone, la règle mobile globale de `.header-actions` empilait les deux boutons, chacun en pleine largeur.
    const actualiser = page.getByRole('button', { name: /Actualiser/ }).first()
    const [boiteNouvel, boiteActualiser] = await Promise.all([bouton, actualiser].map((b) => b.boundingBox().catch(() => null)))
    lectures.liste = {
      formulaireVisible: await page.locator(FORM).isVisible(),
      bouton: await bouton.isVisible(),
      memeLigne: Boolean(boiteNouvel && boiteActualiser)
        && Math.abs((boiteNouvel.y + boiteNouvel.height / 2) - (boiteActualiser.y + boiteActualiser.height / 2)) < 4,
      totalConcorde: totalConcorde(total, await lignesDeLaListe(page)),
    }
    await capturerLesDeuxThemes(page, 'liste', taille)

    if (lectures.liste.bouton) {
      await bouton.click()
      await page.locator(FORM).waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
    }
    const form = page.locator(FORM)
    if (!(await form.isVisible())) return { echec: 'aucun formulaire « Nouvel utilisateur » visible', constats: constater(constats, lectures) }
    await form.locator('[data-champ="role"]').selectOption('enseignant')
    lectures.formulaire = {
      motDePasse: (await form.locator('input[type="password"]').count()) > 0,
      aideRole: (await form.innerText()).replace(/\s+/g, ' '),
      coteACote: await coteACote(page),
    }
    await capturerLesDeuxThemes(page, 'formulaire', taille)

    const jeton = `${taille.nom}${Date.now().toString(36)}`
    const courriel = `ens787-${jeton}@exemple.test`
    await form.locator('[data-champ="nom"]').fill(`Enseignant E2E 787 ${jeton}`)
    await form.locator('[data-champ="courriel"]').fill(courriel)
    const reponse = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/users'), { timeout: ATTENTE })
    await form.locator('button[type="submit"]').click()
    const statut = (await reponse.catch(() => null))?.status() ?? null
    if (statut !== 201) return { echec: `POST /users rend ${statut ?? 'aucune réponse'}, 201 attendu`, constats: constater(constats, lectures) }
    const annonce = form.locator('[role="status"]')
    await annonce.filter({ hasText: jeton }).waitFor({ timeout: ATTENTE }).catch(() => {})
    const ligne = page.locator('tr.user-row', { hasText: courriel }).first()
    await ligne.waitFor({ timeout: ATTENTE }).catch(() => {})
    lectures.cree = {
      annonce: await annonce.innerText().catch(() => ''),
      ligneEnEvidence: await ligne.evaluate((el) => el.classList.contains('ligne-en-evidence')).catch(() => false),
      suite: (await form.innerText().catch(() => '')).replace(/\s+/g, ' '),
    }
    // #787 (2e partie) : la carte du compte créé ; son rôle, son statut et son action tiennent dans l'écran ; le tri
    // par nom reste offert (l'en-tête « Nom », barre de tri au téléphone).
    const cibles = ['.role-badge', '[data-test="statut-activation"]', '.action-btn'].map((s) => ligne.locator(s).first())
    const tri = await page.locator('th.sortable').first().boundingBox().catch(() => null)
    lectures.cartes = {
      ...(await mesurerCartes(page, { tableau: '.users-table', cibles })),
      triVisible: dansLEcran([tri], taille.width),
    }
    await capturerLesDeuxThemes(page, 'cree', taille)
    await ligne.scrollIntoViewIfNeeded().catch(() => {})
    await capturerLaListe(page, '.users-table-wrapper', (theme) => join(dossier, `liste-cartes_${taille.nom}_${theme}.png`))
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

writeFileSync(join(sortie, 'page-utilisateurs.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumePage(resultats)
writeFileSync(join(sortie, 'page-utilisateurs.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

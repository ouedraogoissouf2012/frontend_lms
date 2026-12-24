// #858 (remarque n° 8 du test 2) — « Mes séances » au menu de l'enseignant, au rendu (Chromium). L'enseignant 1 de
// l'école LMS se connecte par l'écran, ouvre /teacher/dashboard, et lit son menu en grand écran (barre latérale) et au
// téléphone (barre du bas, #860), en clair et en sombre (le thème EXACTEMENT comme l'application : classe `dark` sur
// <html>, `data-theme`) : « Mes séances » en 2e position, unique, vers /teacher/seances ; un clic y mène et la page
// « Mes Séances » s'affiche. Les constats sont dans e2e/menu-enseignant.mjs ; une capture par taille, thème et écran.
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, le dossier de sortie. Sorties : menu-enseignant.json, .md, captures.
// Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-menu-enseignant.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { EN_TETE_PAGE, ENTREE, LIBELLE, MENUS, THEMES, constater, indexDeLEntree, nomDeCapture, resumer } from './menu-enseignant.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-menu-enseignant.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'menu-enseignant')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

/** Une capture par thème de l'écran courant. */
async function capturer(page, quoi, taille) {
  for (const theme of THEMES) {
    await basculer(page, theme.sombre)
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(dossier, nomDeCapture(quoi, taille.nom, theme.nom)), fullPage: taille.nom === 'grand' })
  }
}

/**
 * Le menu tel qu'il est rendu : libellé visible (ou, pour une icône seule de la barre du bas #860, son `aria-label` ;
 * ou le `title` d'une barre repliée) et `href` de chaque lien.
 */
const lireLeMenu = (page, selecteur) => page.locator(selecteur).evaluateAll((liens, libelle) => liens
  .filter((a) => a.getClientRects().length > 0)
  .map((a) => ({ libelle: (a.querySelector(libelle)?.textContent || a.getAttribute('aria-label') || a.getAttribute('title') || '').trim(), href: a.getAttribute('href') })), LIBELLE)

async function parcourir(navigateur, taille) {
  const menu = MENUS[taille.nom]
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.enseignant, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return { taille: taille.nom, echec: `connexion refusée : ${alerte}` }
    await page.goto(`${BASE}/teacher/dashboard`, { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
    const barreDuBas = taille.nom === 'telephone' ? await page.locator('.bottom-nav .nav-label').allInnerTexts().catch(() => []) : []
    if (menu.ouvrir) await page.click(menu.ouvrir)
    const ouvert = await page.locator(menu.ouvert).first().waitFor({ timeout: ATTENTE }).then(() => true, () => false)
    if (!ouvert) return { taille: taille.nom, echec: `menu introuvable (${menu.ouvert})` }
    const lus = await lireLeMenu(page, menu.lien)
    await capturer(page, 'menu', taille)

    let arrivee = null
    let titre = null
    const index = indexDeLEntree(lus)
    if (index >= 0) {
      await page.locator(menu.lien).nth(index).click()
      await page.waitForURL((u) => u.pathname === ENTREE.cible, { timeout: ATTENTE }).catch(() => {})
      arrivee = new URL(page.url()).pathname
      titre = await page.locator(EN_TETE_PAGE).first().textContent({ timeout: ATTENTE }).then((t) => t.trim(), () => null)
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
      await capturer(page, 'page', taille)
    }
    const lu = { menu: lus, arrivee, titre }
    return { taille: taille.nom, echec: null, constats: constater(lu), menu: lus, barreDuBas }
  } finally {
    await contexte.close()
  }
}

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    try {
      resultats.push(await parcourir(navigateur, taille))
    } catch (erreur) {
      resultats.push({ taille: taille.nom, echec: `erreur du parcours : ${String(erreur?.message ?? erreur).split('\n')[0]}` })
    }
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'menu-enseignant.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumer(resultats)
writeFileSync(join(sortie, 'menu-enseignant.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

// #864 (recette du 22/12, C01 à C04, T55) — la page de connexion et l'activation du compte, au rendu, pour un anonyme,
// à 1920 puis à 390 (constats : e2e/connexion-et-activation.mjs ; jetons : e2e/connexion-et-activation.php).
// Aucune connexion : le relevé #894 n'en compte aucune de plus. Captures clair et sombre, mêmes noms avant/après :
// `captures/connexion-et-activation/<étape>_<taille>_<thème>.png`.
//
// Usage : node e2e/parcours-connexion-et-activation.mjs <connexion-et-activation.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TAILLES } from './formulaires.mjs'
import { appel } from './gestes.mjs'
import { ACTIVER, DEMANDE_ECOLE, NOUVEAU_LIEN, constater, constatsConnexion, enLigne, resumeConnexion } from './connexion-et-activation.mjs'

const [fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierPrepare || !sortie) {
  console.error('usage : parcours-connexion-et-activation.mjs <connexion-et-activation.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'connexion-et-activation')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturer(page, etape, taille) {
  // Le voile de chargement de l'application (PageLoader) couvrait la page de connexion sur la capture : il est attendu.
  await page.locator('.page-loader-overlay').waitFor({ state: 'hidden', timeout: ATTENTE }).catch(() => {})
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`), fullPage: true })
  }
  await basculer(page, false)
}

async function aller(page, chemin) {
  await page.goto(`${BASE}${chemin}`, { waitUntil: 'domcontentloaded' })
  await page.locator('h1').first().waitFor({ timeout: ATTENTE }).catch(() => {})
}

const liensDe = (page, selecteur) => page.locator(`${selecteur} a`).evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href')]))
const types = async (page) => `${await page.locator('#password').getAttribute('type')} | ${await page.locator('#password_confirmation').getAttribute('type')}`
const chemin = (page) => new URL(page.url()).pathname

/** Un clic, puis le chemin où l'on arrive (borné) : un renvoi vers la connexion se lit tel quel. */
async function cliquerPuisLire(page, lien, attendu) {
  await lien.click()
  await page.waitForURL((u) => u.pathname === attendu, { timeout: ATTENTE }).catch(() => {})
  return chemin(page)
}

async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const lectures = {}
  const fin = (echec) => ({ echec, lectures })
  try {
    await aller(page, '/login')
    lectures.connexion = {
      titre: (await page.locator('h1').first().textContent())?.trim(),
      identifiant: (await page.locator('label[for="username"]').textContent().catch(() => ''))?.trim(),
      membres: enLigne(await liensDe(page, '[data-test="acces-membres"]').catch(() => [])),
      ecole: enLigne(await liensDe(page, '[data-test="demande-espace-ecole"]').catch(() => [])),
      phraseMelee: (await page.locator('body').innerText()).includes('Première connexion'),
    }
    await capturer(page, 'connexion', taille)

    const demande = page.getByRole('link', { name: DEMANDE_ECOLE, exact: true })
    lectures.ecole = { chemin: (await demande.count()) ? await cliquerPuisLire(page, demande, '/ouvrir-une-ecole') : null }

    await aller(page, '/login')
    const activer = page.getByRole('link', { name: ACTIVER, exact: true })
    lectures.activer = { chemin: (await activer.count()) ? await cliquerPuisLire(page, activer, '/activer-mon-compte') : null }
    lectures.activer.titre = (await page.locator('h1').first().textContent().catch(() => ''))?.trim()
    lectures.activer.bouton = (await page.locator('button[type="submit"]').first().textContent().catch(() => ''))?.trim()
    await capturer(page, 'activer', taille)

    // L'attente est posée AVANT la navigation : l'aperçu part au montage de la page.
    const apercu = appel(page, 'POST', '/activation/apercu')
    await aller(page, `/activation/${encodeURIComponent(prepare.echu)}`)
    lectures.expiree = { statut: (await apercu.catch(() => null))?.status() ?? null }
    const nouveau = page.getByRole('link', { name: NOUVEAU_LIEN, exact: true })
    await nouveau.waitFor({ timeout: ATTENTE }).catch(() => {})
    lectures.expiree.lien = await nouveau.isVisible().catch(() => false)
    await capturer(page, 'expiree', taille)
    if (lectures.expiree.lien) {
      lectures.expiree.chemin = await cliquerPuisLire(page, nouveau, '/activer-mon-compte')
      await page.locator(`#institution option[value="${prepare.slug}"]`).waitFor({ state: 'attached', timeout: ATTENTE }).catch(() => {})
      await page.locator('#institution').selectOption(prepare.slug)
      await page.locator('#email').fill(prepare.emailEchu)
      const demandeLien = appel(page, 'POST', '/auth/forgot-password')
      await page.locator('button[type="submit"]').first().click()
      lectures.expiree.demande = (await demandeLien.catch(() => null))?.status() ?? null
    }

    await aller(page, `/activation/${encodeURIComponent(prepare.valide)}`)
    await page.locator('#password').waitFor({ timeout: ATTENTE })
    lectures.afficher = { avant: await types(page) }
    await page.locator('[data-test="afficher-mot-de-passe"]').click({ timeout: ATTENTE }).catch(() => {})
    lectures.afficher.mdp = await types(page)
    await page.locator('[data-test="afficher-confirmation"]').click({ timeout: ATTENTE }).catch(() => {})
    lectures.afficher.confirmation = await types(page)
    await capturer(page, 'afficher', taille)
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
      resultats.push({ taille: taille.nom, echec, constats: constater(constatsConnexion(), lectures) })
    } catch (erreur) {
      resultats.push({ taille: taille.nom, echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] })
    }
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'connexion-et-activation.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumeConnexion(resultats)
writeFileSync(join(sortie, 'connexion-et-activation.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

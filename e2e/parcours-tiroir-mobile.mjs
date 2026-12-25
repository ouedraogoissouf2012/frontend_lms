// #892 — parcours « tiroir ☰ et en-tête du téléphone », au rendu (Chromium, écran tactile, 390×844), sur le serveur
// E2E de la CI (jamais la prod). Les jugements sont dans tiroir-mobile.mjs.
//
// Pour chacun des cinq rôles (supradmin, admin, coordinateur, enseignant, apprenant), connecté par l'écran, dans les
// deux thèmes (EXACTEMENT comme l'application : classe `dark` sur <html>, `data-theme`) :
//   - en-tête : les boîtes VISIBLES de la cloche (« Notifications ») et de l'avatar (« Profil ») lues dans l'en-tête,
//     capturé ;
//   - tiroir : le tiroir ☰ ouvert, ses titres de section et les entrées qui suivent chacun, capturé.
// Aucune écriture : le parcours ne fait que lire des pages. Mêmes noms de captures avant et après.
//
// Usage : node e2e/parcours-tiroir-mobile.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { ROLES_892, TELEPHONE_892, THEMES_892, constaterLEnTete, constaterLeTiroir, nomDeCapture, resumer } from './tiroir-mobile.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-tiroir-mobile.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const ATTENTE = 15000
const MOT_DE_PASSE = process.env.E2E_MOT_DE_PASSE
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
mkdirSync(join(sortie, 'captures', 'tiroir-mobile'), { recursive: true })
const EMAILS = { supradmin: process.env.E2E_SUPRADMIN_EMAIL, ...jeu.comptes }

const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

/**
 * Lu dans la page : la boîte de l'en-tête du téléphone, et de ce qui SE VOIT de sa cloche et de son avatar : le premier
 * enfant de chaque bouton (le pictogramme de la cloche, le rond des initiales), sinon le bouton. La zone tactile de
 * 44px, transparente, n'est pas ce que lit l'utilisateur.
 */
function lireLEnTete() {
  const enBoite = (el) => {
    if (!el) return null
    const b = el.getBoundingClientRect()
    return b.width > 0 && b.height > 0 ? { gauche: b.left, haut: b.top, largeur: b.width, hauteur: b.height } : null
  }
  const visible = (bouton) => (bouton ? enBoite(bouton.firstElementChild) ?? enBoite(bouton) : null)
  const entete = document.querySelector('header.mobile-header')
  if (!entete) return null
  return {
    barre: enBoite(entete),
    cloche: visible(entete.querySelector('button[aria-label="Notifications"]')),
    avatar: visible(entete.querySelector('button[aria-label="Profil"]')),
  }
}

/** Lu dans le tiroir ouvert : chaque titre visible (h1 à h6), et les entrées visibles (liens, boutons) qui le suivent. */
function lireLeTiroir() {
  const tiroir = document.querySelector('.mobile-sidebar')
  if (!tiroir) return null
  const visible = (el) => {
    const b = el.getBoundingClientRect()
    return b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden'
  }
  const elements = [...tiroir.querySelectorAll('h1, h2, h3, h4, h5, h6, a[href], button')].filter(visible)
  const sections = []
  for (const el of elements) {
    if (/^H[1-6]$/.test(el.tagName)) sections.push({ titre: el.innerText, entrees: [] })
    else if (sections.length) sections[sections.length - 1].entrees.push(el.innerText.trim() || el.getAttribute('aria-label') || '')
  }
  return sections
}

const resultats = []
const captures = []
const echecs = []

async function capturer(page, role, vue, theme) {
  const fichier = nomDeCapture(role, vue, theme)
  await page.screenshot({ path: join(sortie, 'captures', fichier) })
  captures.push(fichier)
}

async function jouer(navigateur, role) {
  const contexte = await navigateur.newContext({ viewport: { width: TELEPHONE_892.width, height: TELEPHONE_892.height }, hasTouch: true })
  try {
    const page = await contexte.newPage()
    const { connecte, alerte } = await connecter(page, BASE, EMAILS[role], MOT_DE_PASSE)
    if (!connecte) throw new Error(`connexion refusée : ${alerte}`)
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
    await page.locator('header.mobile-header').waitFor({ timeout: ATTENTE }).catch(() => {})
    await page.waitForTimeout(400)
    for (const theme of THEMES_892) {
      await basculer(page, theme.sombre)
      await page.waitForTimeout(300)
      const entete = await page.evaluate(lireLEnTete)
      await capturer(page, role, 'en-tete', theme.nom)
      resultats.push({ role, vue: `en-tête (${new URL(page.url()).pathname})`, theme: theme.nom, constats: constaterLEnTete(entete) })
    }
    await basculer(page, false)
    await page.locator('header.mobile-header button[aria-label="Menu"]').click()
    await page.locator('.mobile-sidebar').waitFor({ timeout: 5000 }).catch(() => {})
    await page.waitForTimeout(400) // la transition d'ouverture (0,3 s)
    for (const theme of THEMES_892) {
      await basculer(page, theme.sombre)
      await page.waitForTimeout(200)
      const sections = await page.evaluate(lireLeTiroir)
      await capturer(page, role, 'tiroir', theme.nom)
      resultats.push({ role, vue: 'tiroir ☰', theme: theme.nom, constats: constaterLeTiroir(sections) })
    }
  } finally {
    await contexte.close()
  }
}

const navigateur = await chromium.launch()
try {
  for (const role of ROLES_892) {
    if (!EMAILS[role]) {
      echecs.push(`${role} : aucun compte dans le jeu`)
      continue
    }
    try {
      await jouer(navigateur, role)
    } catch (erreur) {
      echecs.push(`${role} : erreur du parcours : ${String(erreur?.message ?? erreur).split('\n')[0]}`)
    }
  }
} finally {
  await navigateur.close()
}

const { markdown, vert } = resumer(resultats, { echecs })
writeFileSync(join(sortie, 'tiroir-mobile.json'), JSON.stringify({ echecs, resultats, captures }, null, 2))
writeFileSync(join(sortie, 'tiroir-mobile.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

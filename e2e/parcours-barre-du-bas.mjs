// #860 (remarque n° 9 du test 2) — parcours « barre du bas au téléphone, icônes seules », au rendu (Chromium, écran
// tactile, 390×844), sur le serveur E2E de la CI (jamais la prod). Les jugements sont dans barre-du-bas.mjs.
//
// Pour chacun des cinq rôles qui ont la barre (supradmin, admin, coordinateur, enseignant, apprenant), connecté par
// l'écran :
//   - accueil : la barre lue sur la page d'arrivée, en clair et en sombre (le thème EXACTEMENT comme l'application :
//     classe `dark` sur <html>, `data-theme`), capturée ;
//   - toucher : chaque icône attendue est TOUCHÉE en son centre (touchscreen.tap, comme un doigt : ce qui la recouvre
//     reçoit le toucher à sa place), la page atteinte et l'icône marquée sont lues, et sur chaque page atteinte rien ne
//     recouvre aucune icône (elementFromPoint) ;
//   - menu : le menu ☰ ouvert, capturé dans les deux thèmes, ne répète aucune icône de la barre.
// Aucune écriture : le parcours ne fait que lire des pages. Mêmes noms de captures avant et après.
//
// Usage : node e2e/parcours-barre-du-bas.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import {
  BARRE_DU_BAS_860, ROLES_860, TELEPHONE_860, THEMES_860, constaterLaBarre, constaterLeMenu, constaterLeRecouvrement,
  constaterLeToucher, nomDeCapture, resumer,
} from './barre-du-bas.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-barre-du-bas.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const ATTENTE = 15000
const MOT_DE_PASSE = process.env.E2E_MOT_DE_PASSE
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
mkdirSync(join(sortie, 'captures', 'barre-du-bas'), { recursive: true })
const EMAILS = { supradmin: process.env.E2E_SUPRADMIN_EMAIL, ...jeu.comptes }

const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

/** Lu dans la page : la barre, ses icônes (boîte, nom, ce que touche leur centre, couleur), le débordement. */
function lire() {
  const toile = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const enRgb = (couleur) => {
    toile.clearRect(0, 0, 1, 1)
    toile.fillStyle = 'rgba(0, 0, 0, 0)'
    toile.fillStyle = couleur
    toile.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = toile.getImageData(0, 0, 1, 1).data
    return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${Math.round((a / 255) * 1000) / 1000})`
  }
  const fondDe = (el) => {
    for (let x = el; x; x = x.parentElement) {
      const f = enRgb(getComputedStyle(x).backgroundColor)
      if (/^rgb\(/.test(f)) return f
    }
    return null
  }
  const un = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${[...e.classList].slice(0, 3).map((c) => `.${c}`).join('')}`
  // Ce qui est touché à la place de l'icône, avec deux ancêtres : assez pour retrouver le fichier en cause.
  const decrire = (e) => [e, e.parentElement, e.parentElement?.parentElement].filter(Boolean).map(un).join(' < ')
  const nav = document.querySelector('nav.bottom-nav')
  const chemin = location.pathname
  if (!nav) return { chemin, barre: null, debordementPage: document.documentElement.scrollWidth - document.documentElement.clientWidth }
  const icones = [...nav.querySelectorAll('a[href]')].map((a) => {
    const r = a.getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    let touche
    if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) touche = `hors de l’écran (centre à ${Math.round(x)}, ${Math.round(y)})`
    else {
      const e = document.elementFromPoint(x, y)
      touche = !e ? 'rien' : a.contains(e) ? 'soi' : decrire(e)
    }
    const icone = a.querySelector('i') ?? a
    return {
      vers: new URL(a.href).pathname, nom: a.getAttribute('aria-label'), largeur: r.width, hauteur: r.height, x, y, touche,
      couleur: enRgb(getComputedStyle(icone).color), active: a.classList.contains('active'), courante: a.getAttribute('aria-current') === 'page',
    }
  })
  return {
    chemin,
    barre: { texte: nav.innerText ?? '', largeurContenu: nav.scrollWidth, largeurVisible: nav.clientWidth, fond: fondDe(nav), icones },
    debordementPage: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }
}

const resultats = []
const captures = []
const echecs = []

async function attendreLaPage(page) {
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  await page.locator('nav.bottom-nav').waitFor({ timeout: ATTENTE }).catch(() => {})
  await page.waitForTimeout(400)
}

async function capturer(page, role, vue, theme) {
  const fichier = nomDeCapture(role, vue, theme)
  await page.screenshot({ path: join(sortie, 'captures', fichier) })
  captures.push(fichier)
}

/** Chaque icône attendue, touchée en son centre depuis la page courante ; la page atteinte est relue. */
async function toucherChaqueIcone(page, role) {
  for (const vers of BARRE_DU_BAS_860[role]) {
    const avant = await page.evaluate(lire)
    const icone = avant.barre?.icones.find((i) => i.vers === vers)
    if (!icone) {
      resultats.push({ role, vue: `toucher ${vers}`, theme: 'clair', constats: [{ libelle: `l’icône ${vers} est dans la barre`, vert: false, lu: (avant.barre?.icones ?? []).map((i) => i.vers).join(', ') || '(aucune barre)' }] })
      continue
    }
    if (!icone.touche.startsWith('hors')) await page.touchscreen.tap(icone.x, icone.y)
    await page.waitForURL((u) => u.pathname === vers || u.pathname.startsWith(`${vers}/`), { timeout: 10000 }).catch(() => {})
    await attendreLaPage(page)
    const apres = await page.evaluate(lire)
    const icones = apres.barre?.icones ?? []
    resultats.push({
      role, vue: `toucher ${vers}`, theme: 'clair',
      constats: [
        { libelle: `l’icône ${vers} est touchable (centre dans l’écran)`, vert: !icone.touche.startsWith('hors'), ...(icone.touche.startsWith('hors') ? { lu: icone.touche } : {}) },
        ...constaterLeToucher(vers, { chemin: apres.chemin, actives: icones.filter((i) => i.active).map((i) => i.vers), courante: icones.filter((i) => i.courante).map((i) => i.vers) }),
        ...icones.map(constaterLeRecouvrement),
      ],
    })
  }
}

/** Le menu ☰ ouvert : ses liens, capturé dans les deux thèmes, puis refermé. */
async function lireLeMenu(page, role) {
  await page.locator('.hamburger-btn').click()
  const ouvert = await page.locator('.mobile-sidebar').waitFor({ timeout: 5000 }).then(() => true, () => false)
  await page.waitForTimeout(400) // la transition d'ouverture (0,3 s)
  const liens = ouvert ? await page.locator('.mobile-sidebar a[href]').evaluateAll((as) => as.map((a) => new URL(a.href).pathname)) : null
  for (const theme of THEMES_860) {
    await basculer(page, theme.sombre)
    await page.waitForTimeout(200)
    await capturer(page, role, 'menu', theme.nom)
  }
  await basculer(page, false)
  resultats.push({ role, vue: 'menu', theme: 'clair', constats: constaterLeMenu(role, liens) })
  if (ouvert) await page.locator('.mobile-sidebar .close-btn').click().catch(() => {})
}

async function jouer(navigateur, role) {
  const contexte = await navigateur.newContext({ viewport: { width: TELEPHONE_860.width, height: TELEPHONE_860.height }, hasTouch: true })
  try {
    const page = await contexte.newPage()
    const { connecte, alerte } = await connecter(page, BASE, EMAILS[role], MOT_DE_PASSE)
    if (!connecte) throw new Error(`connexion refusée : ${alerte}`)
    await attendreLaPage(page)
    for (const theme of THEMES_860) {
      await basculer(page, theme.sombre)
      await page.waitForTimeout(300)
      const lu = await page.evaluate(lire)
      await capturer(page, role, 'accueil', theme.nom)
      resultats.push({ role, vue: `accueil (${lu.chemin})`, theme: theme.nom, constats: constaterLaBarre(role, lu.barre, { debordementPage: lu.debordementPage }) })
    }
    await basculer(page, false)
    await toucherChaqueIcone(page, role)
    await lireLeMenu(page, role)
  } finally {
    await contexte.close()
  }
}

const navigateur = await chromium.launch()
try {
  for (const role of ROLES_860) {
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
writeFileSync(join(sortie, 'barre-du-bas.json'), JSON.stringify({ echecs, resultats, captures }, null, 2))
writeFileSync(join(sortie, 'barre-du-bas.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

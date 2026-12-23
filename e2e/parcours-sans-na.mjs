// #855 (remarque n° 5 du test 2) — le tableau de bord de l'apprenant au rendu (Chromium). L'apprenant de l'école LMS
// se connecte par l'écran, ouvre /student/dashboard, et l'écran est lu en grand écran et au téléphone, en clair et en
// sombre (le thème EXACTEMENT comme l'application : classe `dark` sur <html>, `data-theme`) :
//   - le titre « Tableau de bord » ; aucun « N/A » dans le texte rendu ni dans un `title`/`aria-label` ;
//   - la moyenne : un nombre ou « Pas encore de moyenne » ; la présence : un pourcentage ou « Pas encore mesuré » ;
//   - le contraste de chaque valeur, mesuré et relevé (hors verdict, voir e2e/sans-na.mjs) ;
//   - une capture par taille et par thème, sous les mêmes noms avant et après.
// Le constat d'origine (« je vois N/A pour la moyenne ») : l'apprenant 1 du jeu, inscrit, n'a encore aucune note.
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, le dossier de sortie. Sorties : sans-na.json, sans-na.md, captures.
// Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-sans-na.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { THEMES, constater, contrastes, nomDeCapture, resumer } from './sans-na.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-sans-na.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'sans-na')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

/** Lu dans la page : le titre, le texte rendu, les attributs lus par un lecteur d'écran, et la couleur de chaque valeur. */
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
  const opaque = (el) => /^rgb\(/.test(enRgb(getComputedStyle(el).backgroundColor))
  const fondDe = (el) => {
    for (let x = el; x; x = x.parentElement) if (opaque(x)) return enRgb(getComputedStyle(x).backgroundColor)
    return null
  }
  const app = document.querySelector('#app') ?? document.body
  const stats = [...app.querySelectorAll('.stat-item')]
  const valeurDe = (libelle) => stats.find((s) => s.querySelector('.stat-label')?.textContent.trim() === libelle)
    ?.querySelector('.stat-value')?.textContent.trim() ?? null
  const valeurs = [...app.querySelectorAll('.stat-value, .info-value')]
    .filter((el) => el.getClientRects().length > 0)
    .map((el) => ({ texte: el.textContent.trim(), couleur: enRgb(getComputedStyle(el).color), fond: fondDe(el) }))
  return {
    // Le titre de la PAGE (en-tête d'accueil) : la barre du haut porte aussi un <h1 class="page-title"> ; lu le premier,
    // il rendait le titre vert à tort sur l'AVANT (run 51307030110).
    titre: app.querySelector('.dashboard-content .welcome-header h1')?.textContent.trim() ?? '',
    texte: app.innerText,
    attributs: [...app.querySelectorAll('[title], [aria-label]')].flatMap((el) => [el.getAttribute('title'), el.getAttribute('aria-label')]).filter(Boolean),
    moyenne: valeurDe('Moyenne Générale'),
    presence: valeurDe('Taux de Présence'),
    valeurs,
  }
}

async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.etudiant, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return THEMES.map((t) => ({ taille: taille.nom, theme: t.nom, echec: `connexion refusée : ${alerte}` }))
    await page.goto(`${BASE}/student/dashboard`, { waitUntil: 'domcontentloaded' })
    await page.locator('.stat-value').first().waitFor({ timeout: ATTENTE }).catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
    const resultats = []
    for (const theme of THEMES) {
      await basculer(page, theme.sombre)
      await page.waitForTimeout(400)
      const lu = await page.evaluate(lire)
      await page.screenshot({ path: join(dossier, nomDeCapture(taille.nom, theme.nom)), fullPage: true })
      resultats.push({ taille: taille.nom, theme: theme.nom, echec: null, constats: constater(lu), moyenne: lu.moyenne, presence: lu.presence, contrastes: contrastes(lu.valeurs) })
    }
    return resultats
  } finally {
    await contexte.close()
  }
}

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    try {
      resultats.push(...(await parcourir(navigateur, taille)))
    } catch (erreur) {
      resultats.push({ taille: taille.nom, theme: '—', echec: `erreur du parcours : ${String(erreur?.message ?? erreur).split('\n')[0]}` })
    }
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'sans-na.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumer(resultats)
writeFileSync(join(sortie, 'sans-na.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

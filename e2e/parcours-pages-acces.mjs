// #843 — parcours « les pages d'accès à carte », au rendu (Chromium), sans compte : connexion, mot de passe oublié,
// activation (jeton invalide) ; /ouvrir-une-ecole a sa maquette depuis #847 (parcours-ouvrir-une-ecole.mjs). Décision du user (14/12) : rendre l'interface d'avant #801, une carte blanche
// centrée sur un dégradé, lisible en clair ET en sombre. Chaque page est ouverte dans les deux thèmes du système
// (prefers-color-scheme, lu par l'application au démarrage, comme chez le user) et aux deux tailles ; on mesure :
//   (a) la mise en page : le premier fond opaque au-dessus du titre est une carte blanche, ≤ 28rem, qui contient le
//       formulaire, centrée en grand écran, sur un dégradé ;
//   (b) le contraste de CHAQUE texte visible sur son premier fond opaque : ≥ 4,5:1 (le pire est relevé) ;
//   (c) une capture par page, thème et taille, sous les mêmes noms avant et après.
//
// Usage : node e2e/parcours-pages-acces.mjs <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TAILLES } from './formulaires.mjs'
import { CHARGEURS, STABILISATION_MS, controlerLaCapture } from './demandes.mjs'
import { PAGES_ACCES, SCHEMAS, controlerLaMiseEnPage, controlerLesContrastes, nomDeCapture, resumeMarkdown } from './pages-acces.mjs'

const [sortie] = process.argv.slice(2)
if (!sortie) { console.error('usage : parcours-pages-acces.mjs <sortie>'); process.exit(2) }
const BASE = 'http://127.0.0.1:4173'
mkdirSync(join(sortie, 'captures', 'pages-acces'), { recursive: true })

const controles = []
const captures = []
const noter = (controle, defaut, mesure = null) => controles.push({ controle, verdict: defaut ? 'ROUGE' : 'VERT', defaut: defaut || null, mesure })

async function attendreSansChargeur(page) {
  for (const selecteur of CHARGEURS) await page.locator(selecteur).first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(STABILISATION_MS)
}

/** Tout est lu dans la page : couleurs normalisées en rgb()/rgba() par un canevas, quel que soit leur format CSS. */
function mesurer(titre) {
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
  const degrade = (el) => getComputedStyle(el).backgroundImage.includes('gradient')
  const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).opacity !== '0'

  const h1 = [...document.querySelectorAll('h1')].find((e) => visible(e) && e.textContent.trim() === titre) ?? null
  let carte = null
  for (let el = h1?.parentElement; el; el = el.parentElement) if (opaque(el)) { carte = el; break }
  let surDegrade = false
  for (let el = carte?.parentElement; el; el = el.parentElement) if (degrade(el)) { surDegrade = true; break }
  const r = carte?.getBoundingClientRect()

  const textes = []
  for (const el of document.body.querySelectorAll('*')) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'OPTION', 'TEXTAREA', 'INPUT', 'SELECT'].includes(el.tagName) || !visible(el)) continue
    const propre = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim()
    if (!propre) continue
    let fond = null
    let surUnDegrade = false
    for (let x = el; x; x = x.parentElement) {
      if (opaque(x)) { fond = enRgb(getComputedStyle(x).backgroundColor); break }
      if (degrade(x)) { surUnDegrade = true; break }
    }
    textes.push({ texte: propre, couleur: enRgb(getComputedStyle(el).color), fond, surDegrade: surUnDegrade })
  }
  return {
    carte: carte && {
      fond: enRgb(getComputedStyle(carte).backgroundColor),
      largeur: r.width, gauche: r.left, droite: r.right,
      contientFormulaire: Boolean(carte.querySelector('form')),
    },
    degrade: surDegrade,
    fenetre: document.documentElement.clientWidth,
    textes,
  }
}

const navigateur = await chromium.launch()
for (const schema of SCHEMAS) {
  const contexte = await navigateur.newContext({ colorScheme: schema.colorScheme })
  const page = await contexte.newPage()
  for (const acces of PAGES_ACCES) {
    for (const taille of TAILLES) {
      const cas = `${acces.id} (${schema.nom}, ${taille.nom})`
      await page.setViewportSize({ width: taille.width, height: taille.height })
      await page.goto(`${BASE}${acces.chemin}`, { waitUntil: 'domcontentloaded' }).catch(() => {})
      await page.getByRole('heading', { name: acces.titre, exact: true }).first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {})
      await attendreSansChargeur(page)
      const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme')).catch(() => null)
      if (theme !== (schema.colorScheme === 'dark' ? 'dark' : 'light')) {
        noter(`${cas} : le thème du système est appliqué`, `data-theme = « ${theme} » pour un système ${schema.colorScheme}`)
      }
      const mesure = await page.evaluate(mesurer, acces.titre).catch((e) => ({ erreur: String(e?.message ?? e).split('\n')[0] }))
      if (mesure.erreur) {
        noter(`${cas} : mesure`, `mesure impossible : ${mesure.erreur}`)
        continue
      }
      noter(`${cas} : carte blanche centrée sur un dégradé (interface d’avant #801)`, controlerLaMiseEnPage(mesure, acces, taille.nom),
        mesure.carte ? `fond ${mesure.carte.fond}, ${Math.round(mesure.carte.largeur)}px, dégradé ${mesure.degrade ? 'oui' : 'non'}` : 'aucune carte')
      const { defaut, pire } = controlerLesContrastes(mesure.textes)
      noter(`${cas} : chaque texte se lit (≥ 4,5:1)`, defaut, pire ? `pire : « ${pire.texte.slice(0, 40)} » ${pire.rapport}:1 sur ${mesure.textes.length} textes` : null)

      const nom = nomDeCapture(acces, schema.nom, taille.nom)
      const visibles = []
      for (const s of CHARGEURS) if (await page.locator(s).first().isVisible().catch(() => false)) visibles.push(s)
      const defautCapture = controlerLaCapture(nom, visibles)
      if (defautCapture) noter(`${cas} : capture`, defautCapture)
      await page.screenshot({ path: join(sortie, 'captures', nom), fullPage: true }).then(() => captures.push(nom)).catch(() => {})
    }
  }
  await contexte.close()
}
await navigateur.close()

writeFileSync(join(sortie, 'pages-acces.json'), JSON.stringify({ controles, captures }, null, 2))
writeFileSync(join(sortie, 'pages-acces.md'), resumeMarkdown(controles, captures))
const rouges = controles.filter((c) => c.verdict === 'ROUGE')
console.log(`#843 les pages d'accès : ${controles.length} contrôles, ${rouges.length} ROUGE, ${captures.length} captures`)
for (const r of rouges) console.log(`  ROUGE ${r.controle} : ${r.defaut}`)
process.exit(rouges.length || captures.length !== PAGES_ACCES.length * SCHEMAS.length * TAILLES.length ? 1 : 0)

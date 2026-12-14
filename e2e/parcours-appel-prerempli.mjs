// #797 (écran de lms_backend#1885 lot 2) — l'appel d'une séance TERMINÉE, ouvert par l'enseignant, arrive pré-rempli
// par le temps cumulé en visio. Captures en clair et en sombre, grand écran et téléphone, ouvert puis corrigé à la
// main. Les noms ne dépendent pas du front mesuré : la paire AVANT (frontend_ref=dev) / APRÈS se compare directement
// (`captures/appel/<étape>_<taille>_<thème>.png`).
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, la séance montée par e2e/appel-prerempli.php, le dossier de sortie.
// Sorties : appel-prerempli.json, appel-prerempli.md, captures. Code de sortie 1 dès qu'un constat attendu manque.
//
// Usage : node e2e/parcours-appel-prerempli.mjs <jeu.json> <appel-prerempli.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { CONSTATS_APPEL, MARQUES_VISIBLES, constater, resumeAppel } from './appel-prerempli.mjs'

const [fichierJeu, fichierSeance, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeance || !sortie) {
  console.error('usage : parcours-appel-prerempli.mjs <jeu.json> <appel-prerempli.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seance = JSON.parse(readFileSync(fichierSeance, 'utf8'))
const dossier = join(sortie, 'captures', 'appel')
mkdirSync(dossier, { recursive: true })

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

/**
 * Ouvre l'appel de la séance montée depuis sa carte, à une taille. La carte ne montre pas le titre (matière, date,
 * heure) : la bonne carte est celle dont « Faire l'appel » lit l'appel de LA séance montée (`/seances/<id>/appel`),
 * un critère qui tient avant comme après. Les autres fenêtres ouvertes en chemin sont refermées.
 */
async function ouvrirLAppel(page, taille) {
  await page.setViewportSize({ width: taille.width, height: taille.height })
  await page.goto(`${BASE}/teacher/seances`, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  await page.locator('.seance-card').first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {})
  const boutons = page.locator('.seance-card').getByRole('button', { name: /Faire l.appel/ })
  const total = await boutons.count()
  for (let i = 0; i < total; i++) {
    const lecture = page.waitForResponse((r) => /\/lms\/seances\/\d+\/appel$/.test(new URL(r.url()).pathname), { timeout: 15000 }).catch(() => null)
    await boutons.nth(i).click({ timeout: 5000 }).catch(() => boutons.nth(i).dispatchEvent('click'))
    const reponse = await lecture
    if (reponse && new URL(reponse.url()).pathname.endsWith(`/seances/${seance.seance}/appel`)) {
      const vue = await page.locator('.appel-table').waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false)
      if (!vue) return { echec: 'la classe de l’appel ne s’affiche pas' }
      await page.waitForTimeout(500)
      return { echec: null }
    }
    await page.getByRole('button', { name: 'Fermer' }).first().click({ timeout: 5000 }).catch(() => {})
  }
  return { echec: `aucune des ${total} carte(s) « Faire l’appel » de /teacher/seances n’ouvre la séance ${seance.seance}` }
}

/**
 * Chaque marque (select) tient-elle dans la fenêtre de l'appel, sans défilement horizontal ? Le texte du DOM ne le dit
 * pas : une colonne hors de la fenêtre y est quand même. Rend MARQUES_VISIBLES, ou les élèves dont la marque déborde.
 */
async function lireLaVisibilite(page) {
  const debordent = await page.locator('.appel-table select').evaluateAll((selects) => selects.filter((select) => {
    const corps = select.closest('.modal-body') ?? document.documentElement
    const zone = corps.getBoundingClientRect()
    const r = select.getBoundingClientRect()
    return corps.scrollWidth > corps.clientWidth + 1 || r.left < zone.left - 1 || r.right > Math.min(zone.right, window.innerWidth) + 1
  }).map((select) => select.getAttribute('aria-label') ?? select.name))
  return debordent.length ? `hors de la fenêtre : ${debordent.join(', ')}` : MARQUES_VISIBLES
}

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    const page = await navigateur.newPage()
    const resultat = { taille: taille.nom, echec: null, constats: [] }
    try {
      const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.enseignant, process.env.E2E_MOT_DE_PASSE)
      resultat.echec = connecte ? (await ouvrirLAppel(page, taille)).echec : `connexion refusée : ${alerte}`
      if (!resultat.echec) {
        await capturerLesDeuxThemes(page, 'ouvert', taille)
        const ouvert = await page.locator('.appel-table').innerText()
        const pied = (await page.getByRole('button', { name: /Tout valider|Enregistrer l.appel/ }).allInnerTexts()).join(' ')
        const seuil = (await page.locator('.appel-seuil').allInnerTexts()).join(' ')
        const visibilite = await lireLaVisibilite(page)
        // La correction à la main : Eleve 3 (absent par le calcul) passe « Présent », ramené dans la vue pour la capture.
        const ligneCorrigee = page.locator('.appel-table tbody tr').nth(2)
        await ligneCorrigee.locator('select').selectOption('present')
        await ligneCorrigee.scrollIntoViewIfNeeded().catch(() => {})
        await page.waitForTimeout(300)
        await capturerLesDeuxThemes(page, 'corrige', taille)
        const corrige = await page.locator('.appel-table tbody tr').nth(2).innerText()
        resultat.constats = constater({ ouvert, pied, seuil, corrige, visibilite })
      }
    } catch (erreur) {
      resultat.echec = `erreur du parcours : ${String(erreur?.message ?? erreur).split('\n')[0]}`
    }
    try {
      // Un échec se montre : l'écran tel que le parcours l'a laissé.
      if (resultat.echec) await page.screenshot({ path: join(dossier, `echec_${taille.nom}.png`), fullPage: true })
    } catch {
      // La capture de diagnostic n'est jamais un verdict.
    } finally {
      await page.close()
    }
    resultats.push(resultat)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'appel-prerempli.json'), JSON.stringify({ seance, attendus: CONSTATS_APPEL, resultats }, null, 2))
const { markdown, vert } = resumeAppel(resultats)
writeFileSync(join(sortie, 'appel-prerempli.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

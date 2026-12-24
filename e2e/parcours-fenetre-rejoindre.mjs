// #859 (découverte du test 2) — la fenêtre « Rejoindre le cours » : textes en français correct, et un bloc de
// consentement propre à chaque rôle. À chaque taille (1920 et 390), l'enseignant 1, sur « Mes séances », démarre sa
// séance pour de vrai (« Démarrer maintenant » : start puis join du produit) et lit la fenêtre qui s'ouvre ; puis
// l'apprenant 1, sur la fiche de la même séance, touche « Rejoindre le cours » et lit la sienne. Lecture du texte RENDU
// (`innerText` de la carte), jamais du code. Captures en clair et en sombre : le haut de la fenêtre, puis le bloc de
// consentement amené dans la vue (la zone `.mode-choix__corps` défile, #861), mêmes noms avant/après.
//
// Jitsi ne se joue pas : le parcours sort par « Ne pas rejoindre », qui ne charge aucune visio.
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, les séances montées par e2e/fenetre-rejoindre.php, la sortie.
// Sorties : fenetre-rejoindre.json, fenetre-rejoindre.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-fenetre-rejoindre.mjs <jeu.json> <fenetre-rejoindre-seances.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { constater, resumeFenetreRejoindre } from './fenetre-rejoindre.mjs'

const [fichierJeu, fichierSeances, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeances || !sortie) {
  console.error('usage : parcours-fenetre-rejoindre.mjs <jeu.json> <fenetre-rejoindre-seances.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seances = JSON.parse(readFileSync(fichierSeances, 'utf8'))
const dossier = join(sortie, 'captures', 'fenetre-rejoindre')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const CARTE = '.mode-choix__carte'

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})

/** Sortir de la fenêtre par le geste réel ; sans cela, la reprise (R8) la rouvrirait par-dessus l'écran suivant. */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await bouton.isVisible().catch(() => false)) await bouton.click()
  await attendreRendu(page)
}

/** Une page connectée, à la taille ; une reprise de participation (R8) proposée à l'arrivée est refusée. */
async function ouvrir(navigateur, taille, compte, url) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const { connecte, alerte } = await connecter(page, BASE, compte, process.env.E2E_MOT_DE_PASSE)
  if (!connecte) return { contexte, page, echec: `connexion refusée : ${alerte}` }
  await page.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  return { contexte, page, echec: null }
}

/**
 * La fenêtre ouverte : son texte rendu, et deux captures par thème (le haut, puis le bloc de consentement dans la vue).
 * @returns {Promise<string|null>} le texte, ou null si la fenêtre ne s'ouvre pas
 */
async function lireLaFenetre(page, role, taille) {
  const carte = page.locator(CARTE).first()
  if (!(await carte.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) return null
  await page.waitForTimeout(500)
  const texte = await carte.evaluate((e) => e.innerText).catch(() => '')
  await capturerLesDeuxThemes(page, `${role}-haut`, taille)
  await page.locator('.mode-choix .consent').first().scrollIntoViewIfNeeded().catch(() => {})
  await page.waitForTimeout(250)
  await capturerLesDeuxThemes(page, `${role}-consentement`, taille)
  return texte
}

/** L'enseignant : « Démarrer maintenant » sur la carte de sa séance, puis la fenêtre. */
async function enseignant(navigateur, taille, lectures) {
  const seance = seances[taille.nom]
  const { contexte, page, echec } = await ouvrir(navigateur, taille, jeu.comptes.enseignant, '/teacher/seances')
  try {
    if (echec) return echec
    const carte = page.locator('.seance-card', { hasText: seance.plage }).first()
    if (!(await carte.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
      return `carte de la séance ${seance.plage} absente de « Mes séances »`
    }
    const bouton = carte.getByRole('button', { name: 'Démarrer maintenant' })
    if (!(await bouton.isVisible().catch(() => false))) return `« Démarrer maintenant » absent de la carte ${seance.plage}`
    await bouton.scrollIntoViewIfNeeded()
    await bouton.click()
    const texte = await lireLaFenetre(page, 'enseignant', taille)
    if (texte === null) return 'la fenêtre « Rejoindre le cours » ne s’ouvre pas pour l’enseignant'
    lectures.enseignant = texte
    await nePasRejoindre(page)
    return null
  } catch (erreur) {
    await page.screenshot({ path: join(dossier, `erreur-enseignant_${taille.nom}.png`), fullPage: true }).catch(() => {})
    throw erreur
  } finally {
    await contexte.close()
  }
}

/** L'apprenant, sur la fiche de la séance démarrée : « Rejoindre le cours », puis la fenêtre. */
async function apprenant(navigateur, taille, lectures) {
  const { id } = seances[taille.nom]
  const { contexte, page, echec } = await ouvrir(navigateur, taille, jeu.comptes.etudiant, `/seances/${id}`)
  try {
    if (echec) return echec
    const bouton = page.getByRole('button', { name: 'Rejoindre le cours' }).first()
    if (!(await bouton.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
      return '« Rejoindre le cours » absent de la fiche de séance'
    }
    await bouton.scrollIntoViewIfNeeded()
    await bouton.click()
    const texte = await lireLaFenetre(page, 'apprenant', taille)
    if (texte === null) return 'la fenêtre « Rejoindre le cours » ne s’ouvre pas pour l’apprenant'
    lectures.apprenant = texte
    await nePasRejoindre(page)
    return null
  } catch (erreur) {
    await page.screenshot({ path: join(dossier, `erreur-apprenant_${taille.nom}.png`), fullPage: true }).catch(() => {})
    throw erreur
  } finally {
    await contexte.close()
  }
}

/** L'erreur et son journal Playwright : la première ligne seule ne dit ni quel bouton ni pourquoi. */
const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    const lectures = {}
    let echec = null
    try {
      echec = await enseignant(navigateur, taille, lectures)
      if (!echec) echec = await apprenant(navigateur, taille, lectures)
    } catch (erreur) {
      echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
    }
    resultats.push({ taille: taille.nom, echec, lectures, constats: constater(lectures) })
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'fenetre-rejoindre.json'), JSON.stringify({ seances, resultats }, null, 2))
const { markdown, vert } = resumeFenetreRejoindre(resultats)
writeFileSync(join(sortie, 'fenetre-rejoindre.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

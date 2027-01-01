// #921-a (décision du user du 25/12, corps de #921) — « Classes » montre toutes les périodes par défaut, au rendu.
// L'admin de l'école LMS, à 1920 puis à 390 ; la Période « en cours » et les deux classes sont montées par
// e2e/classes-toutes-periodes.php, dont la sortie donne les libellés. Le détail des constats est dans
// e2e/classes-toutes-periodes.mjs. Aucune réponse n'est simulée : tout vient du vrai serveur.
// Captures clair/sombre, mêmes noms avant/après : `captures/classes-toutes-periodes/<étape>_<taille>_<thème>.png`.
//
// Usage : node e2e/parcours-classes-toutes-periodes.mjs <jeu.json> <préparation.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { constater } from './page-utilisateurs.mjs'
import { TAILLES_921, TOUTES_LES_PERIODES, constatsToutesPeriodes, resumeToutesPeriodes } from './classes-toutes-periodes.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-classes-toutes-periodes.mjs <jeu.json> <préparation.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'classes-toutes-periodes')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

/**
 * Les captures montrent le filtre et la liste : la page défile dans un conteneur interne (une capture pleine page ne
 * montrerait que l'en-tête à 390), le filtre est donc amené en haut de l'écran avant la prise de vue.
 */
async function capturer(page, etape, taille) {
  await page.locator('select.filtre-periode-choix').evaluate((el) => el.scrollIntoView({ block: 'start' })).catch(() => {})
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const visible = (loc, timeout = 5000) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false)
const cache = (loc, timeout = 5000) => loc.waitFor({ state: 'hidden', timeout }).then(() => true, () => false)
const echapper = (texte) => texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** La carte d'une classe, par son libellé EXACT (« Periode en cours 921 E2E » ne prend pas « Sans periode … »). */
const carte = (page, libelle) => page.locator('.class-name', { hasText: new RegExp(`^\\s*${echapper(libelle)}\\s*$`) }).first()
const choixAffiche = (choix) => choix.evaluate((s) => s.options[s.selectedIndex]?.text.trim() ?? '').catch(() => '')

async function classesToutesPeriodes(page, taille, lectures) {
  const sansPeriode = carte(page, prepare.classes.sans_periode.libelle)
  const dePeriode = carte(page, prepare.classes.de_la_periode.libelle)
  await page.goto(`${BASE}/admin/classes`, { waitUntil: 'domcontentloaded' })
  await page.locator('.class-card, .empty-state, .error-state').first().waitFor({ timeout: ATTENTE }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  const choix = page.locator('select.filtre-periode-choix')
  const options = await choix.locator('option').allInnerTexts().catch(() => [])
  lectures.filtre = {
    enCoursProposee: options.map((o) => o.trim()).includes(`${prepare.periode_libelle} (en cours)`),
    parDefaut: await choixAffiche(choix),
  }
  lectures.liste = { sansPeriode: await visible(sansPeriode, ATTENTE), dePeriode: await visible(dePeriode) }
  await capturer(page, 'classes-par-defaut', taille)

  await choix.selectOption(String(prepare.periode), { timeout: 3000 }).catch(() => {})
  lectures.choix = { dePeriodeGardee: await visible(dePeriode), sansPeriodeMasquee: await cache(sansPeriode) }
  await capturer(page, 'periode-choisie', taille)

  await choix.selectOption({ label: TOUTES_LES_PERIODES }, { timeout: 3000 }).catch(() => {})
  lectures.retour = { sansPeriodeRendue: await visible(sansPeriode) }
}

async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const lectures = {}
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return { echec: `connexion refusée : ${alerte}`, constats: constater(constatsToutesPeriodes(), lectures) }
    await classesToutesPeriodes(page, taille, lectures)
    return { echec: null, constats: constater(constatsToutesPeriodes(), lectures) }
  } catch (erreur) {
    // Un échec du parcours se VOIT : l'écran au moment de l'erreur, sous un nom fixe.
    await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
    throw erreur
  } finally {
    await contexte.close()
  }
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES_921) {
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

writeFileSync(join(sortie, 'classes-toutes-periodes.json'), JSON.stringify(resultats, null, 2))
const { markdown, vert } = resumeToutesPeriodes(resultats)
writeFileSync(join(sortie, 'classes-toutes-periodes.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

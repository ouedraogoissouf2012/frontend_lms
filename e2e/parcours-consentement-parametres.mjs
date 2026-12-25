// #899 — la gestion retire son consentement visio dans ses Paramètres. Le jeu (e2e/consentement-parametres.php) a
// déposé, pour le coordinateur et l'admin, un consentement aux trois finalités et monté une visio EN COURS.
//
// Chaque rôle de la gestion se connecte UNE fois, puis, à chaque taille (1920, puis 390) :
//   - le coordinateur entre dans la visio par la fiche (« Rejoindre le cours ») et lit le bloc de consentement de la
//     fenêtre, puis en sort par « Ne pas rejoindre » (aucune salle chargée, la participation est compensée) ;
//   - « Paramètres » (/admin/settings) : la section « Consentement visio » est cherchée par son titre, son cadre est
//     comparé à celui de « Sécurité », et ses lignes sont lues avec la RÉPONSE de GET /visio/consent ;
//   - au grand écran « Retirer » sur Captation, au téléphone « Tout retirer » : le POST doit réussir, puis la page est
//     RECHARGÉE et le serveur relu (corps de la réponse), l'écran devant dire la même chose.
// Le supradmin (sans établissement) ouvre ses Paramètres : aucune section, aucune lecture du consentement.
// Captures en clair et en sombre de la section, mêmes noms avant/après.
//
// Usage : node e2e/parcours-consentement-parametres.mjs <jeu.json> <consentement-parametres.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { ATTENDU, TITRE, TOUT_RETIRER, constaterLaGestion, constaterLeSupradmin, resumer } from './consentement-parametres.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-consentement-parametres.mjs <jeu.json> <consentement-parametres.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const PARAMETRES = '/admin/settings'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'consentement-parametres')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, nom) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(dossier, `${nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const estLeConsentement = (r, methode) => r.request().method() === methode && new URL(r.url()).pathname.endsWith('/visio/consent')
const visible = (loc) => loc.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false)

/** Sortir de la fenêtre par le geste réel (la participation écrite par `join` est compensée par `leave`). */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await bouton.isVisible().catch(() => false)) await bouton.click()
  await attendreRendu(page)
}

/** La section des Paramètres, trouvée par son titre ; et celle de « Sécurité », sa voisine de référence. */
const laSection = (page, titre) => page.locator('.settings-section', { has: page.getByRole('heading', { name: titre, exact: true }) })

/**
 * Ouvre (ou recharge) les Paramètres. Rend la section si elle paraît, avec le corps de la réponse de GET /visio/consent
 * qui a nourri l'écran ; sinon `section: false`.
 */
async function ouvrirLesParametres(page) {
  const lecture = page.waitForResponse((r) => estLeConsentement(r, 'GET'), { timeout: ATTENTE }).catch(() => null)
  await page.goto(`${BASE}${PARAMETRES}`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  if (!(await visible(page.getByRole('heading', { name: 'Paramètres', exact: true }).first()))) return { pageLue: false, section: false }
  const section = laSection(page, TITRE)
  if (!(await visible(section.first()))) return { pageLue: true, section: false }
  const reponse = await lecture
  const serveur = reponse ? (await reponse.json().catch(() => null))?.data ?? null : null
  await page.waitForTimeout(300)
  const lignes = await section.first().locator('li > span').allInnerTexts()
  return { pageLue: true, section: true, serveur, lignes }
}

/** Le cadre mesuré (fond, rayon, marge intérieure, taille et graisse du titre) d'une section. */
const mesurer = (loc) => loc.first().evaluate((e) => {
  const s = getComputedStyle(e)
  const h = e.querySelector('h2')
  const t = h ? getComputedStyle(h) : null
  return { fond: s.backgroundColor, rayon: s.borderRadius, marge: s.padding, titre: t ? `${t.fontSize} ${t.fontWeight}` : '' }
}).catch(() => null)

/** Un geste de retrait : le POST doit réussir ; puis la page est rechargée et le serveur relu. */
async function retirer(page, bouton) {
  const depot = page.waitForResponse((r) => estLeConsentement(r, 'POST'), { timeout: ATTENTE }).catch(() => null)
  await bouton.click()
  const reponse = await depot
  if (!reponse) return { echec: 'aucun dépôt POST /visio/consent après le geste' }
  if (reponse.status() !== 200) return { echec: `dépôt refusé : HTTP ${reponse.status()} ${await reponse.text().catch(() => '')}` }
  const relu = await ouvrirLesParametres(page)
  return relu.section ? { lu: { serveur: relu.serveur, lignes: relu.lignes } } : { echec: 'section absente après rechargement' }
}

/** Le coordinateur, sur la fiche de la visio en cours : « Rejoindre le cours », puis le bloc de la fenêtre. */
async function lireLaFenetre(page) {
  await page.goto(`${BASE}/seances/${prepare.seance.id}`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  const bouton = page.getByRole('button', { name: 'Rejoindre le cours' }).first()
  if (!(await visible(bouton))) return { echec: '« Rejoindre le cours » absent de la fiche de la visio en cours' }
  await bouton.scrollIntoViewIfNeeded()
  await bouton.click()
  const bloc = page.locator('.mode-choix .consent').first()
  if (!(await visible(bloc))) return { echec: 'la fenêtre « Rejoindre le cours » ne s’ouvre pas pour le coordinateur' }
  const texte = await bloc.evaluate((e) => e.innerText).catch(() => '')
  await nePasRejoindre(page)
  return { texte }
}

/** Les gestes d'une taille : « Retirer » sur Captation au grand écran ; « Tout retirer » au téléphone. */
const GESTES = Object.freeze({
  grand: Object.freeze({ ouverture: ATTENDU.depart, geste: '« Retirer » sur Captation, relu', attendu: ATTENDU.retirer }),
  telephone: Object.freeze({ ouverture: ATTENDU.retirer, geste: `« ${TOUT_RETIRER} », relu`, attendu: ATTENDU.toutRetirer }),
})

const boutonDuGeste = (section, taille) => (taille === 'grand'
  ? section.first().locator('li', { hasText: 'Captation' }).getByRole('button', { name: 'Retirer', exact: true })
  : section.first().getByRole('button', { name: TOUT_RETIRER, exact: true }))

/** Une taille pour un rôle de la gestion (page déjà connectée). */
async function uneTaille(page, role, taille) {
  await page.setViewportSize({ width: taille.width, height: taille.height })
  const lu = { section: false, cadre: {}, gestes: [] }
  if (role === 'coordinateur') {
    const fenetre = await lireLaFenetre(page)
    if (fenetre.echec) return { echec: fenetre.echec, lu }
    lu.fenetre = fenetre.texte
  }
  const ouvert = await ouvrirLesParametres(page)
  if (!ouvert.pageLue) return { echec: 'la page Paramètres ne s’affiche pas', lu }
  lu.section = ouvert.section
  if (!ouvert.section) {
    await capturerLesDeuxThemes(page, `${role}-parametres_${taille.nom}`)
    return { echec: null, lu }
  }
  const section = laSection(page, TITRE)
  lu.cadre = { section: await mesurer(section), voisine: await mesurer(laSection(page, 'Sécurité')) }
  await section.first().scrollIntoViewIfNeeded()
  await capturerLesDeuxThemes(page, `${role}-consentement_${taille.nom}`)
  const plan = GESTES[taille.nom]
  lu.gestes.push({ geste: 'à l’ouverture', lu: { serveur: ouvert.serveur, lignes: ouvert.lignes }, attendu: plan.ouverture })
  const apres = await retirer(page, boutonDuGeste(section, taille.nom))
  if (apres.echec) return { echec: apres.echec, lu }
  lu.gestes.push({ geste: plan.geste, lu: apres.lu, attendu: plan.attendu })
  await laSection(page, TITRE).first().scrollIntoViewIfNeeded()
  await capturerLesDeuxThemes(page, `${role}-consentement-retire_${taille.nom}`)
  return { echec: null, lu }
}

/** L'erreur et son journal Playwright : la première ligne seule ne dit ni quel bouton ni pourquoi. */
const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

async function laGestion(navigateur, role, resultats) {
  const [premiere] = TAILLES
  const contexte = await navigateur.newContext({ viewport: { width: premiere.width, height: premiere.height } })
  const page = await contexte.newPage()
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes[role], process.env.E2E_MOT_DE_PASSE)
    if (!connecte) {
      resultats.push({ qui: role, echec: `connexion refusée : ${alerte}`, constats: [] })
      return
    }
    for (const taille of TAILLES) {
      let echec = null
      let lu = { section: false }
      try {
        ({ echec, lu } = await uneTaille(page, role, taille))
      } catch (erreur) {
        echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
        await page.screenshot({ path: join(dossier, `erreur-${role}_${taille.nom}.png`), fullPage: true }).catch(() => {})
      }
      resultats.push({ qui: `${role} — ${taille.nom}`, echec, lu, constats: constaterLaGestion(lu) })
    }
  } finally {
    await contexte.close()
  }
}

async function leSupradmin(navigateur, resultats) {
  const [taille] = TAILLES
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const appels = []
  page.on('request', (r) => { if (new URL(r.url()).pathname.endsWith('/visio/consent')) appels.push(`${r.method()} ${r.url()}`) })
  try {
    const { connecte, alerte } = await connecter(page, BASE, process.env.E2E_SUPRADMIN_EMAIL, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) {
      resultats.push({ qui: 'supradmin', echec: `connexion refusée : ${alerte}`, constats: [] })
      return
    }
    const lu = await ouvrirLesParametres(page)
    await capturerLesDeuxThemes(page, `supradmin-parametres_${taille.nom}`)
    resultats.push({ qui: `supradmin — ${taille.nom}`, echec: null, lu: { ...lu, appels }, constats: constaterLeSupradmin({ ...lu, appels }) })
  } catch (erreur) {
    resultats.push({ qui: 'supradmin', echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] })
  } finally {
    await contexte.close()
  }
}

const navigateur = await chromium.launch()
const resultats = []
try {
  await laGestion(navigateur, 'coordinateur', resultats)
  await laGestion(navigateur, 'admin', resultats)
  await leSupradmin(navigateur, resultats)
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'consentement-parametres.json'), JSON.stringify({ prepare, resultats }, null, 2))
const { markdown, vert } = resumer(resultats)
writeFileSync(join(sortie, 'consentement-parametres.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

// lms_backend#1936 (R4) — la carte « Rappels de séance » des Paramètres de la gestion : l'admin règle les rappels et le
// fuseau de son école, le coordinateur les consulte. Le jeu (e2e/rappels-ecole.php) a vérifié que les deux écoles
// lisent le défaut au départ (la veille, 15 min avant, GMT).
//
// Pour l'école LMS, puis pour l'école KLASSCI (deux volets) :
// 1. L'admin, à 1920 : le serveur (corps des deux GET) et les listes disent le défaut ; il choisit « 12 h avant » et
//    GMT+1, l'aperçu annonce l'heure d'envoi, « Enregistrer » : les deux PUT sont lus (statut et corps relu), le toast
//    aussi ; la page RECHARGÉE relit le serveur. À 390 : le choix est relu, rien ne déborde.
// 2. Le coordinateur, à 1920 puis à 390 : il lit le choix de son admin, champs désactivés, sans bouton, et n'écrit rien.
// L'école KLASSCI part du défaut après le choix de l'école LMS : le réglage d'une école est sans effet sur l'autre.
// Captures en clair et en sombre, mêmes noms avant/après.
//
// Usage : node e2e/parcours-rappels-ecole.mjs <jeu.json> <jeu-klassci.json> <rappels-ecole-prepare.json> <sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import {
  BOUTON, CHEMIN_FUSEAU, CHEMIN_RAPPELS, CHOIX, DEPART, PARAMETRES, TOAST_ENREGISTRES,
  constaterLAdmin, constaterLaConsultation, resumer,
} from './rappels-ecole.mjs'

const [fichierJeu, fichierJeuKlassci, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierJeuKlassci || !fichierPrepare || !sortie) {
  console.error('usage : parcours-rappels-ecole.mjs <jeu.json> <jeu-klassci.json> <rappels-ecole-prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeux = {
  lms: JSON.parse(readFileSync(fichierJeu, 'utf8')),
  klassci: JSON.parse(readFileSync(fichierJeuKlassci, 'utf8')),
}
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'rappels-ecole')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculerLeTheme = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, nom) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculerLeTheme(page, sombre)
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(dossier, `${nom}_${theme}.png`) })
  }
  await basculerLeTheme(page, false)
}

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const visible = (loc, ms = ATTENTE) => loc.waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false)
const versLesReglages = (url) => { const p = new URL(url).pathname; return p.endsWith(CHEMIN_RAPPELS) || p.endsWith(CHEMIN_FUSEAU) }
const reponseDe = (page, methode, cheminAttendu) => page.waitForResponse(
  (r) => r.request().method() === methode && new URL(r.url()).pathname.endsWith(cheminAttendu), { timeout: ATTENTE },
).catch(() => null)
/** La valeur relue par le serveur, dans le CORPS de sa réponse (un code HTTP seul ne prouve rien). */
const donnees = async (reponse) => (reponse ? (await reponse.json().catch(() => null))?.data ?? null : null)
const laCarte = (page) => page.locator('[data-test="rappels-de-l-ecole"]')

/** La fenêtre « Rejoindre le cours » (#859) peut couvrir la page : on en sort par le geste réel (comme #899, #914). */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await visible(bouton, 3000)) await bouton.click()
  await attendreRendu(page)
}

/** Ouvre (ou recharge) les Paramètres : la carte, les deux GET lus, les listes, l'état des champs et du bouton. */
async function ouvrir(page) {
  const lectures = [reponseDe(page, 'GET', CHEMIN_RAPPELS), reponseDe(page, 'GET', CHEMIN_FUSEAU)]
  await page.goto(`${BASE}${PARAMETRES}`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  const carte = laCarte(page)
  if (!(await visible(carte)) || !(await visible(page.locator('#rappels-ecole-premier')))) return { carte: false }
  const [rappels, fuseau] = await Promise.all(lectures.map(async (l) => donnees(await l)))
  const champs = ['#rappels-ecole-actifs', '#rappels-ecole-premier', '#rappels-ecole-fuseau']
  const etats = await Promise.all(champs.map((c) => page.locator(c).isDisabled()))
  await carte.scrollIntoViewIfNeeded()
  return {
    carte: true,
    serveur: { premier: rappels?.premier_rappel_minutes ?? null, second: rappels?.second_rappel_minutes ?? null, zone: fuseau?.zone ?? null },
    ecran: {
      premier: Number(await page.locator('#rappels-ecole-premier').inputValue()),
      second: Number(await page.locator('#rappels-ecole-second').inputValue()),
      zone: await page.locator('#rappels-ecole-fuseau').inputValue(),
    },
    desactives: etats.every(Boolean) ? true : (etats.some(Boolean) ? null : false),
    bouton: (await carte.getByRole('button', { name: BOUTON, exact: true }).count()) > 0,
    debordement: await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  }
}

/** Le geste réel de l'admin : « 12 h avant », GMT+1, l'aperçu lu, puis « Enregistrer » ; les deux PUT et le toast. */
async function choisirEtEnregistrer(page) {
  await page.locator('#rappels-ecole-premier').selectOption(String(CHOIX.premier))
  await page.locator('#rappels-ecole-fuseau').selectOption(CHOIX.zone)
  const apercu = await page.locator('[data-test="apercu-des-rappels"]').innerText().catch(() => null)
  const ecritures = [reponseDe(page, 'PUT', CHEMIN_RAPPELS), reponseDe(page, 'PUT', CHEMIN_FUSEAU)]
  await laCarte(page).getByRole('button', { name: BOUTON, exact: true }).click()
  const [rappels, fuseau] = await Promise.all(ecritures)
  const [lusRappels, luFuseau] = [await donnees(rappels), await donnees(fuseau)]
  const toast = page.locator('[data-test="toasts-infos"] .toast-message', { hasText: TOAST_ENREGISTRES }).first()
  return {
    apercu,
    rappels: { statut: rappels?.status() ?? null, relu: lusRappels ? { premier: lusRappels.premier_rappel_minutes, second: lusRappels.second_rappel_minutes } : null },
    fuseau: { statut: fuseau?.status() ?? null, relu: luFuseau?.zone ?? null },
    toast: (await visible(toast, 5000)) ? await toast.innerText() : null,
  }
}

/** L'erreur et son journal Playwright : la première ligne seule ne dit ni quel bouton ni pourquoi. */
const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

/** Un compte, connecté UNE fois, à chaque taille. L'admin joue le geste à la première taille. */
async function unCompte(navigateur, { ecole, role, regle, depart }, resultats) {
  const qui = `${ecole}-${role}`
  const [premiere] = TAILLES
  const contexte = await navigateur.newContext({ viewport: { width: premiere.width, height: premiere.height } })
  const page = await contexte.newPage()
  const ecritures = []
  page.on('request', (r) => { if (r.method() !== 'GET' && versLesReglages(r.url())) ecritures.push(`${r.method()} ${new URL(r.url()).pathname}`) })
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeux[ecole].comptes[role], process.env.E2E_MOT_DE_PASSE)
    if (!connecte) {
      resultats.push({ qui, echec: `connexion refusée : ${alerte}`, constats: [] })
      return
    }
    for (const taille of TAILLES) {
      await page.setViewportSize({ width: taille.width, height: taille.height })
      let echec = null
      let constats = []
      try {
        const attendu = regle && taille === premiere ? depart : CHOIX
        const lu = { attendu, ouverture: await ouvrir(page) }
        await capturerLesDeuxThemes(page, `${qui}-parametres_${taille.nom}`)
        if (regle && taille === premiere && lu.ouverture.carte) {
          lu.geste = await choisirEtEnregistrer(page)
          await capturerLesDeuxThemes(page, `${qui}-enregistre_${taille.nom}`)
          lu.relu = await ouvrir(page)
        }
        constats = regle ? constaterLAdmin(lu) : constaterLaConsultation({ ...lu, ecritures: [...ecritures] })
      } catch (erreur) {
        echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
        await page.screenshot({ path: join(dossier, `erreur-${qui}_${taille.nom}.png`), fullPage: true }).catch(() => {})
      }
      resultats.push({ qui: `${qui} — ${taille.nom}`, echec, constats })
    }
  } finally {
    await contexte.close()
  }
}

/** L'école LMS, puis l'école KLASSCI : chacune part du défaut (vérifié par le jeu), son admin d'abord. */
const COMPTES = Object.freeze([
  { ecole: 'lms', role: 'admin', regle: true, depart: DEPART },
  { ecole: 'lms', role: 'coordinateur', regle: false },
  { ecole: 'klassci', role: 'admin', regle: true, depart: DEPART },
  { ecole: 'klassci', role: 'coordinateur', regle: false },
])

const navigateur = await chromium.launch()
const resultats = []
try {
  if (!prepare?.depart?.lms || !prepare?.depart?.klassci) {
    resultats.push({ qui: 'jeu', echec: 'départ non vérifié (rappels-ecole.php)', constats: [] })
  } else {
    for (const compte of COMPTES) await unCompte(navigateur, compte, resultats)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'rappels-ecole.json'), JSON.stringify({ depart: prepare.depart ?? null, resultats }, null, 2))
const { markdown, vert } = resumer(resultats)
writeFileSync(join(sortie, 'rappels-ecole.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

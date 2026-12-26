// front#914, lms_backend#1936 — les rappels de séance s'enregistrent sur le SERVEUR, et la page du lien du courriel
// attend un clic. Le jeu (e2e/rappels-preference.php) donne le lien signé de l'apprenant de l'école LMS, tel que le
// courriel le portera (LienDeDesabonnement::pourLaPage), et a vérifié que ses rappels sont actifs au départ.
//
// 1. Le lien, SANS connexion, à 1920 puis à 390 : l'ouverture n'écrit RIEN (toute requête vers la porte signée est
//    relevée dans le réseau) ; « Désactiver les rappels de séance » poste, la réponse du serveur est lue ; à 1920,
//    « Réactiver les rappels » supprime. Au bout : coupés.
// 2. L'apprenant de l'école LMS se connecte : ses Paramètres lisent « coupés » (le lien et l'interrupteur sont la
//    même préférence) ; il les réactive à 1920, puis les coupe à 390.
// 3. L'enseignant et le coordinateur de l'école LMS, et l'apprenant de l'école KLASSCI : actifs au départ, coupés à
//    1920, réactivés à 390.
// Chaque geste des Paramètres : le PUT est lu (statut et corps), le toast aussi, puis la page est RECHARGÉE et le
// serveur relu (corps de GET), l'interrupteur devant dire la même chose. Rien n'est gardé dans le navigateur.
// Captures en clair et en sombre, mêmes noms avant/après.
//
// Usage : node e2e/parcours-rappels-preference.mjs <jeu.json> <jeu-klassci.json> <rappels-preference-prepare.json> <sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import {
  CHEMIN_LIEN, CHEMIN_PREFERENCE, LIBELLES, LIEN, PARAMETRES, constaterLeLien, constaterLesParametres, resumer, texteDuToast,
} from './rappels-preference.mjs'

const [fichierJeu, fichierJeuKlassci, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierJeuKlassci || !fichierPrepare || !sortie) {
  console.error('usage : parcours-rappels-preference.mjs <jeu.json> <jeu-klassci.json> <rappels-preference-prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeux = {
  lms: JSON.parse(readFileSync(fichierJeu, 'utf8')),
  klassci: JSON.parse(readFileSync(fichierJeuKlassci, 'utf8')),
}
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'rappels-preference')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
/** Le temps laissé à la page du lien, après le réseau au repos, pour écrire si elle le faisait à l'ouverture. */
const VEILLE_OUVERTURE_MS = 2500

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
const chemin = (r) => new URL(r.url()).pathname
const estLaPreference = (r, methode) => r.request().method() === methode && chemin(r).endsWith(CHEMIN_PREFERENCE)
/** La porte signée de l'API (`/api/rappels/desabonnement/{compte}`) ; la page du front a le même segment, hors `/api`. */
const versLaPorte = (url) => { const p = new URL(url).pathname; return p.startsWith('/api/') && p.includes(CHEMIN_LIEN) }
const estLaPorte = (r, methode) => r.request().method() === methode && versLaPorte(r.url())
/** La valeur relue par le serveur, dans le CORPS de sa réponse (un code HTTP seul ne prouve rien). */
const corpsLu = async (reponse) => {
  const v = reponse ? (await reponse.json().catch(() => null))?.data?.rappels_de_seance : null
  return typeof v === 'boolean' ? v : null
}

async function attendreActif(entree) {
  const fin = Date.now() + ATTENTE
  while (Date.now() < fin) {
    if (await entree.isEnabled().catch(() => false)) return true
    await new Promise((r) => { setTimeout(r, 100) })
  }
  return false
}

/** L'interrupteur des rappels dans les Paramètres, trouvé par son libellé exact. */
const lInterrupteur = (page, role) => page.locator('.preference-item', { has: page.getByText(LIBELLES[role], { exact: true }) })

/**
 * La fenêtre « Rejoindre le cours » (#859) s'ouvre d'elle-même sur toute page quand le compte a une visio EN COURS à
 * reprendre (#814) : les pas précédents du jeu en montent. Elle couvre l'écran et prend les clics. On en sort par le
 * geste réel, « Ne pas rejoindre », comme le parcours #899 (la participation écrite par `join` est compensée).
 */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await visible(bouton, 3000)) await bouton.click()
  await attendreRendu(page)
}

/** Ouvre (ou recharge) les Paramètres ; rend le corps de GET mes-preferences et l'état de l'interrupteur. */
async function ouvrirLesParametres(page, role) {
  const lecture = page.waitForResponse((r) => estLaPreference(r, 'GET'), { timeout: ATTENTE }).catch(() => null)
  await page.goto(`${BASE}${PARAMETRES[role]}`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  const item = lInterrupteur(page, role)
  if (!(await visible(item.first()))) return { interrupteur: false }
  const serveur = await corpsLu(await lecture)
  const entree = item.first().locator('input[type="checkbox"]')
  await attendreActif(entree)
  return { interrupteur: true, serveur, coche: await entree.isChecked() }
}

/** Le geste réel : un clic sur l'interrupteur ; le PUT et le toast qui suit sont lus. */
async function basculer(page, role, voulu) {
  const ecriture = page.waitForResponse((r) => estLaPreference(r, 'PUT'), { timeout: ATTENTE }).catch(() => null)
  const item = lInterrupteur(page, role).first()
  await item.scrollIntoViewIfNeeded()
  await item.locator('.toggle-slider').click()
  const reponse = await ecriture
  const geste = { voulu, statut: reponse?.status() ?? null, serveur: await corpsLu(reponse), toast: null }
  const toast = page.locator('[data-test="toasts-infos"] .toast-message', { hasText: texteDuToast(voulu) }).first()
  if (await visible(toast, 5000)) geste.toast = await toast.innerText()
  return geste
}

/** Les préférences locales qui parleraient encore de rappels (clés des Paramètres, storageKeys.js). */
const lireLeNavigateur = (page) => page.evaluate(() => ['userPreferences', 'teacherPreferences', 'adminPreferences']
  .map((k) => [k, localStorage.getItem(k)])
  .filter(([, v]) => v !== null && /reminder|rappel/i.test(v))
  .map(([k, v]) => `${k}=${v}`))

/** Une taille des Paramètres : ouverture, geste, rechargement. */
async function uneTailleDesParametres(page, role, depart, origine) {
  const ouverture = await ouvrirLesParametres(page, role)
  const lu = { interrupteur: ouverture.interrupteur, depart, origine, ouverture }
  if (!ouverture.interrupteur) return lu
  lu.geste = await basculer(page, role, !depart)
  lu.relu = await ouvrirLesParametres(page, role)
  lu.navigateur = await lireLeNavigateur(page)
  return lu
}

/** L'erreur et son journal Playwright : la première ligne seule ne dit ni quel bouton ni pourquoi. */
const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

/**
 * Un compte, connecté UNE fois, à chaque taille : `depart` à 1920, son contraire à 390 (le geste de 1920 l'y a mis).
 * @param {{ ecole: 'lms'|'klassci', role: string, depart: boolean, origine?: string }} compte
 */
async function lesParametres(navigateur, { ecole, role, depart, origine }, resultats) {
  const qui = `${ecole}-${role}`
  const [premiere] = TAILLES
  const contexte = await navigateur.newContext({ viewport: { width: premiere.width, height: premiere.height } })
  const page = await contexte.newPage()
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeux[ecole].comptes[role], process.env.E2E_MOT_DE_PASSE)
    if (!connecte) {
      resultats.push({ qui, echec: `connexion refusée : ${alerte}`, constats: [] })
      return
    }
    let attendu = depart
    for (const taille of TAILLES) {
      await page.setViewportSize({ width: taille.width, height: taille.height })
      let echec = null
      let lu = { interrupteur: false, depart: attendu }
      try {
        lu = await uneTailleDesParametres(page, role, attendu, taille === premiere ? origine : undefined)
        if (lu.interrupteur) await lInterrupteur(page, role).first().scrollIntoViewIfNeeded()
        await capturerLesDeuxThemes(page, `${qui}-parametres_${taille.nom}`)
      } catch (erreur) {
        echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
        await page.screenshot({ path: join(dossier, `erreur-${qui}_${taille.nom}.png`), fullPage: true }).catch(() => {})
      }
      resultats.push({ qui: `${qui} — ${taille.nom}`, echec, lu, constats: constaterLesParametres(lu, LIBELLES[role]) })
      attendu = !attendu
    }
  } finally {
    await contexte.close()
  }
}

/** Un clic sur la page du lien : la réponse de la porte est lue, puis le titre de la page. */
async function cliquerSurLeLien(page, bouton, methode, attendu, titreAttendu) {
  const reponse = page.waitForResponse((r) => estLaPorte(r, methode), { timeout: ATTENTE }).catch(() => null)
  await page.getByRole('button', { name: bouton, exact: true }).click()
  const lue = await reponse
  const titre = page.getByRole('heading', { level: 1, name: titreAttendu, exact: true })
  const vu = await visible(titre, 5000)
  return {
    bouton, methode, attendu, titreAttendu,
    statut: lue?.status() ?? null,
    serveur: await corpsLu(lue),
    titre: vu ? await titre.innerText() : await page.locator('h1').first().innerText().catch(() => null),
  }
}

/** Le lien, sans connexion, à une taille : ouverture veillée, puis les clics du plan. */
async function lePlanDuLien(navigateur, taille, clics, resultats) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const ecritures = []
  page.on('request', (r) => { if (versLaPorte(r.url())) ecritures.push(`${r.method()} ${new URL(r.url()).pathname}`) })
  const lu = { pageLue: false, ecrituresALOuverture: null, clics: [] }
  let echec = null
  try {
    await page.goto(prepare.lien, { waitUntil: 'domcontentloaded' })
    await attendreRendu(page)
    await page.waitForTimeout(VEILLE_OUVERTURE_MS)
    lu.pageLue = await visible(page.getByRole('button', { name: LIEN.desactiver, exact: true }), 5000)
    lu.ecrituresALOuverture = [...ecritures]
    await capturerLesDeuxThemes(page, `lien-ouvert_${taille.nom}`)
    if (lu.pageLue) {
      for (const [bouton, methode, attendu, titreAttendu, nom] of clics) {
        lu.clics.push(await cliquerSurLeLien(page, bouton, methode, attendu, titreAttendu))
        await capturerLesDeuxThemes(page, `lien-${nom}_${taille.nom}`)
      }
    }
  } catch (erreur) {
    echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
    await page.screenshot({ path: join(dossier, `erreur-lien_${taille.nom}.png`), fullPage: true }).catch(() => {})
  } finally {
    await contexte.close()
  }
  resultats.push({ qui: `lien, sans connexion — ${taille.nom}`, echec, lu, constats: constaterLeLien(lu) })
}

const COUPER = [LIEN.desactiver, 'POST', false, LIEN.titreCoupes, 'coupe']
const REACTIVER = [LIEN.reactiver, 'DELETE', true, LIEN.titreReactives, 'reactive']
/** À 1920 : couper puis réactiver ; à 390 : couper. Au bout, l'apprenant a ses rappels coupés, par le lien. */
const CLICS_DU_LIEN = Object.freeze({ grand: [COUPER, REACTIVER], telephone: [COUPER] })

const COMPTES = Object.freeze([
  { ecole: 'lms', role: 'etudiant', depart: false, origine: 'coupés par le lien du courriel' },
  { ecole: 'lms', role: 'enseignant', depart: true },
  { ecole: 'lms', role: 'coordinateur', depart: true },
  { ecole: 'klassci', role: 'etudiant', depart: true },
])

const navigateur = await chromium.launch()
const resultats = []
try {
  if (typeof prepare.lien !== 'string' || prepare.lien === '') {
    resultats.push({ qui: 'jeu', echec: 'aucun lien préparé (rappels-preference.php)', constats: [] })
  } else {
    for (const taille of TAILLES) await lePlanDuLien(navigateur, taille, CLICS_DU_LIEN[taille.nom], resultats)
  }
  for (const compte of COMPTES) await lesParametres(navigateur, compte, resultats)
} finally {
  await navigateur.close()
}

// Le lien signé n'est PAS recopié dans les sorties : seul l'identifiant de l'apprenant l'est.
writeFileSync(join(sortie, 'rappels-preference.json'), JSON.stringify({ etudiant: prepare.etudiant, resultats }, null, 2))
const { markdown, vert } = resumer(resultats)
writeFileSync(join(sortie, 'rappels-preference.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

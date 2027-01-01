// #947 — la carte de séance du coordinateur (« Séances & Visio », /coordinateur/seances, CoordinatorSeanceCard) dit
// l'enseignant responsable, et l'état de son invitation s'il attend son activation, comme les cartes de la gestion
// (#871-d). Les séances sont montées par e2e/carte-coordinateur.php : le TP A, dont le responsable est un enseignant
// dédié EN ATTENTE, et le contrôle B, dont le responsable est le formateur ACTIVÉ, deux éligibles du même couple.
// Le coordinateur, à 1920 puis à 390 :
// 1. les cartes de A et de B : le nom de chaque responsable ; la mention sur A seule ;
// 2. « Modifier » B (#964) : l'enseignant en attente choisi et enregistré ; la carte relue dit son nom et la mention ;
// 3. « Modifier » B : le formateur rendu ; la carte relue dit son nom, sans mention (B est prêt pour la taille suivante).
// Captures clair et sombre, mêmes noms avant/après : `captures/carte-coordinateur/<étape>_<taille>_<thème>.png`, et la
// carte seule (`<étape>-carte`).
//
// Entrées : le jeu de e2e/ecole-lms.ps1, la sortie de e2e/carte-coordinateur.php, le dossier de sortie.
// Sorties : carte-coordinateur.json, carte-coordinateur.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-carte-coordinateur.mjs <jeu.json> <carte-coordinateur-prepare.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { MARQUE_INVITATION } from './responsable-choisi.mjs'
import { constater, resumeCarteCoordinateur } from './carte-coordinateur.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-carte-coordinateur.mjs <jeu.json> <carte-coordinateur-prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'carte-coordinateur')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const COURT = 5000
const MENTION = '[data-test="invitation-en-attente"]'
const RESPONSABLE = '[data-test="responsable-de-seance"]'

const chemin = (url) => new URL(url).pathname
const estListe = (r) => r.request().method() === 'GET' && chemin(r.url()).endsWith('/lms/seances/upcoming')
const estEligibles = (r) => r.request().method() === 'GET' && chemin(r.url()).endsWith('/lms/seances/responsables-eligibles')
const estModification = (r) => r.request().method() === 'PUT' && /\/lms\/seances\/\d+$/.test(chemin(r.url()))
const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const visible = (loc, timeout = ATTENTE) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false)
const texteDe = async (loc, timeout = COURT) => ((await visible(loc, timeout)) ? (await loc.innerText()).replace(/\s+/g, ' ').trim() : null)
const carteDe = (page, seance) => page.locator(`.seance-card[data-seance-id="${seance.id}"]`)

/**
 * « Comment souhaitez-vous suivre ? » peut s'ouvrir seule à l'arrivée (visio laissée en cours par un pas précédent) et
 * couvrir la page : le parcours n'y entre pas, il en sort par le geste réel (« Ne pas rejoindre »).
 */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await visible(bouton, 2000)) {
    await bouton.click()
    await attendreRendu(page)
  }
}

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

/** La page entière et la carte seule, en clair puis en sombre. */
async function capturer(page, etape, taille, carte) {
  await carte.scrollIntoViewIfNeeded({ timeout: COURT }).catch(() => {})
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`), fullPage: true, animations: 'disabled' })
    await carte.screenshot({ path: join(dossier, `${etape}-carte_${taille.nom}_${theme}.png`), animations: 'disabled', timeout: COURT })
      .catch(() => {})
  }
  await basculer(page, false)
}

/**
 * Ce qu'une carte dit de son responsable : le nom lu (ou null), la mention (texte et cible du lien, ou null) et le
 * NOMBRE de mentions ; `null` partout si la carte est introuvable (rien n'est supposé).
 */
async function lireLaCarte(carte) {
  if (!(await visible(carte))) return { nom: null, mention: null, mentions: null }
  const nom = await texteDe(carte.locator(RESPONSABLE).first())
  const mention = carte.locator(MENTION).first()
  const lue = (await visible(mention, COURT))
    ? {
        texte: (await mention.innerText()).replace(/\s+/g, ' ').trim(),
        lien: await mention.locator('a').first().getAttribute('href', { timeout: COURT }).catch(() => null),
      }
    : null
  return { nom, mention: lue, mentions: await carte.locator(MENTION).count() }
}

/** Ce qui est parti et ce que le serveur a rendu, d'une réponse PUT. */
async function lireLEnvoi(reponse) {
  if (!reponse) return null
  const charge = reponse.request().postDataJSON() ?? {}
  const corps = await reponse.json().catch(() => null)
  return {
    envoye: Object.hasOwn(charge, 'responsable_id') ? charge.responsable_id : 'absent',
    statut: reponse.status(),
    rendu: corps?.data?.responsable_id ?? null,
  }
}

/** 1. L'écran du coordinateur, la liste chargée. */
async function ouvrirLesSeances(page) {
  const liste = page.waitForResponse(estListe, { timeout: ATTENTE }).catch(() => null)
  await page.goto(`${BASE}/coordinateur/seances`, { waitUntil: 'domcontentloaded' })
  await liste
  await attendreRendu(page)
  await nePasRejoindre(page)
}

/**
 * 2 et 3. « Modifier » le contrôle B : l'option `libelle` choisie, « Enregistrer » ; rend l'envoi, une fois la liste
 * relue (la carte est rafraîchie par `updated`). `null` si la carte, le bouton ou le champ manquent.
 */
async function choisirPourLeControle(page, libelle) {
  const carte = carteDe(page, prepare.controle)
  const bouton = carte.getByRole('button', { name: 'Modifier' })
  if (!(await visible(bouton))) return null
  const eligibles = page.waitForResponse(estEligibles, { timeout: ATTENTE }).catch(() => null)
  await bouton.click()
  await eligibles
  const fenetre = page.locator('.modal-container').last()
  const champ = fenetre.locator('select[name="responsable"]')
  if (!(await visible(champ, COURT))) return null
  await champ.selectOption({ label: libelle })
  const envoi = page.waitForResponse(estModification, { timeout: ATTENTE }).catch(() => null)
  const relue = page.waitForResponse(estListe, { timeout: ATTENTE }).catch(() => null)
  await fenetre.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  const lu = await lireLEnvoi(await envoi)
  await relue
  await attendreRendu(page)
  return lu
}

async function parcourir(page, taille, lectures) {
  await page.setViewportSize({ width: taille.width, height: taille.height })
  await ouvrirLesSeances(page)
  const a = await lireLaCarte(carteDe(page, prepare.attente))
  const b = await lireLaCarte(carteDe(page, prepare.controle))
  Object.assign(lectures, { attenteNom: a.nom, attenteMention: a.mention, controleNom: b.nom, controleMention: b.mentions })
  await capturer(page, 'cartes', taille, carteDe(page, prepare.attente))
  if (a.mentions === null || b.mentions === null) return `carte du TP ${prepare.attente.id} ou ${prepare.controle.id} absente`

  lectures.choixEnvoi = await choisirPourLeControle(page, `${prepare.attente.enseignant.nom} ${MARQUE_INVITATION}`)
  const choisi = await lireLaCarte(carteDe(page, prepare.controle))
  Object.assign(lectures, { choixNom: choisi.nom, choixMention: choisi.mention })
  await capturer(page, 'choix', taille, carteDe(page, prepare.controle))

  lectures.retourEnvoi = await choisirPourLeControle(page, prepare.controle.enseignant.nom)
  const rendu = await lireLaCarte(carteDe(page, prepare.controle))
  Object.assign(lectures, { retourNom: rendu.nom, retourMention: rendu.mentions })
  await capturer(page, 'retour', taille, carteDe(page, prepare.controle))
  return null
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  const page = await (await navigateur.newContext()).newPage()
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.coordinateur, process.env.E2E_MOT_DE_PASSE)
  for (const taille of TAILLES) {
    const lectures = {}
    let echec = connecte ? null : `connexion refusée : ${alerte}`
    if (!echec) {
      try {
        echec = await parcourir(page, taille, lectures)
      } catch (erreur) {
        echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
        await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
      }
    }
    resultats.push({ compte: 'coordinateur', taille: taille.nom, echec, lectures, constats: constater(lectures, prepare) })
  }
  await page.context().close()
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'carte-coordinateur.json'), JSON.stringify({ prepare, resultats }, null, 2))
const { markdown, vert } = resumeCarteCoordinateur(resultats)
writeFileSync(join(sortie, 'carte-coordinateur.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

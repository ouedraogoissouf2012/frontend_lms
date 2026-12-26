// #903 — le coordinateur modère sans enregistrer. Il participe déjà à une visio EN COURS de l'enseignant 1 : à
// l'ouverture de l'application, la reprise du produit (VisioRoom : `visio/active`, puis le vrai `join`) lui propose le
// choix du mode, et il entre. La salle simulée émet la jonction puis le démarrage de l'enregistrement
// (`recordingStatusChanged`, comme Jicofo) : modérateur (`is_moderator`), il relit la politique servie et la fait
// appliquer par l'API de la salle, et voit « Donner la parole ». Il n'a pas le droit d'enregistrer : la barre n'offre pas
// « Enregistrer le cours ». Grand écran et téléphone, clair et sombre.
//
// Les ordres Jitsi sont idempotents : deux modérateurs qui les appliquent (l'enseignant et la gestion) posent le même
// état de la salle.
//
// LIMITE DÉCLARÉE : aucun serveur Jitsi en CI. Le constructeur `JitsiMeetExternalAPI` est l'ESPION de #897
// (FAUX_JITSI_ESPION) : on vérifie les APPELS à l'API de la salle, pas un vrai Jitsi. Tout le reste est réel :
// `visio/active`, `join`, `recording`, `recording/intervenants`.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, la séance de e2e/moderateur-explicite.php, le dossier de sortie.
// Sorties : moderateur-explicite.json, moderateur-explicite.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-moderateur-explicite.mjs <jeu.json> <moderateur-explicite-seance.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { FAUX_JITSI_ESPION, lectureDesBoutons, lectureDesCommandes } from './parler-en-salle.mjs'
import {
  constater, constatsModerateur, lectureDuBoutonEnregistrer, lectureDuJoin, resumeModerateur,
} from './moderateur-explicite.mjs'

const [fichierJeu, fichierSeance, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeance || !sortie) {
  console.error('usage : parcours-moderateur-explicite.mjs <jeu.json> <moderateur-explicite-seance.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const montage = JSON.parse(readFileSync(fichierSeance, 'utf8'))
const seanceId = montage.seance.id
const noms = { A: montage.apprenants.A.nom, B: montage.apprenants.B.nom }
const dossier = join(sortie, 'captures', 'moderateur')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(dossier, `salle_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const texteDe = async (locator) => (await locator.allInnerTexts().catch(() => [])).join(' ').replace(/\s+/g, ' ')

/** Les lignes du panneau : chaque apprenant, avec ou sans « Donner la parole ». */
async function lireLesLignes(page) {
  const lignes = page.locator('.moderation-en-salle__apprenant')
  const lues = []
  for (let i = 0; i < await lignes.count(); i++) {
    const ligne = lignes.nth(i)
    const nom = (await ligne.locator('.moderation-en-salle__nom').innerText().catch(() => '')).trim()
    lues.push({ nom, bouton: await ligne.getByRole('button', { name: 'Donner la parole' }).count() > 0 })
  }
  return lues.sort((x, y) => x.nom.localeCompare(y.nom))
}

/**
 * L'entrée : un chargement complet de sa page des séances, la reprise propose le choix du mode, « Rejoindre le cours ».
 * Rend la réponse de `join` lue (ou la raison d'un échec).
 */
async function entrerDansLaSalle(page) {
  const joinLu = page.waitForResponse((r) => r.request().method() === 'POST'
    && new URL(r.url()).pathname.endsWith(`/seances/${seanceId}/join`), { timeout: ATTENTE }).catch(() => null)
  // lms_backend#1926 : la fenêtre de la gestion relit son consentement au serveur ; on attend cette relecture (absente
  // d'un front plus ancien : 5 s au plus) pour que « Rejoindre » dépose le choix réel, la Captation accordée par le jeu.
  const consentementLu = page.waitForResponse((r) => r.request().method() === 'GET'
    && new URL(r.url()).pathname.endsWith('/visio/consent'), { timeout: 5000 }).catch(() => null)
  await page.goto(`${BASE}/coordinateur/seances`, { waitUntil: 'domcontentloaded' })
  const reponse = await joinLu
  if (!reponse) return { echec: `la reprise n’a pas appelé join pour la séance ${seanceId}` }
  const corps = await reponse.json().catch(() => null)
  const choix = page.getByRole('dialog', { name: 'Comment souhaitez-vous suivre ?' })
  if (!(await choix.waitFor({ timeout: ATTENTE }).then(() => true, () => false))) {
    return { echec: `le choix du mode n’a pas paru (join HTTP ${reponse.status()})`, join: corps?.data }
  }
  await consentementLu
  await choix.getByRole('button', { name: 'Rejoindre le cours' }).click()
  const quitter = page.getByRole('button', { name: 'Quitter le cours' })
  const ouverte = await quitter.waitFor({ timeout: ATTENTE }).then(() => true, () => false)
  return ouverte ? { echec: null, join: corps?.data } : { echec: 'la salle ne s’est pas ouverte', join: corps?.data }
}

/** Ce que fait Jicofo : la jonction, puis l'enregistrement qui démarre (Jibri). Attend la relecture de la politique. */
async function demarrerLEnregistrement(page) {
  await page.evaluate(() => window.__emettreJitsi('videoConferenceJoined', { roomName: 'e2e' }))
  const statutLu = page.waitForResponse((r) => r.request().method() === 'GET'
    && new URL(r.url()).pathname.endsWith(`/seances/${seanceId}/recording`), { timeout: ATTENTE }).catch(() => null)
  await page.evaluate(() => window.__emettreJitsi('recordingStatusChanged', { on: true, mode: 'file' }))
  await statutLu
  await page.locator('.moderation-en-salle__apprenant').first().waitFor({ timeout: ATTENTE }).catch(() => {})
  await page.waitForTimeout(600)
}

/** Les lectures d'une taille, la salle ouverte. */
async function lire(page, join) {
  return {
    join: lectureDuJoin(join),
    appliquees: lectureDesCommandes(await page.evaluate(() => window.__appelsJitsi ?? [])),
    panneau: await texteDe(page.locator('.moderation-en-salle')),
    boutons: lectureDesBoutons(await lireLesLignes(page)),
    enregistrer: lectureDuBoutonEnregistrer(await page.locator('.visio-room__record').allInnerTexts().catch(() => [])),
  }
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
/** Les appels visio de la page du coordinateur (méthode, chemin, statut) : le diagnostic d'un rouge. */
const reseau = []
try {
  const contexte = await navigateur.newContext()
  await contexte.addInitScript(FAUX_JITSI_ESPION)
  const page = await contexte.newPage()
  page.on('response', (r) => {
    const chemin = new URL(r.url()).pathname
    if (chemin.includes('/visio') || chemin.includes(`/seances/${seanceId}/`)) reseau.push(`${r.request().method()} ${chemin} ${r.status()}`)
  })
  const { connecte, alerte } = await connecter(page, BASE, montage.coordinateur ?? jeu.comptes.coordinateur, process.env.E2E_MOT_DE_PASSE)
  // UNE entrée, puis la même salle lue à chaque taille : le coordinateur ne rejoint qu'une fois.
  let entree = connecte ? null : { echec: `connexion refusée : ${alerte}` }
  for (const taille of TAILLES) {
    try {
      await page.setViewportSize({ width: taille.width, height: taille.height })
      if (!entree) {
        entree = await entrerDansLaSalle(page)
        if (!entree.echec) await demarrerLEnregistrement(page)
      }
      if (entree.echec) {
        resultats.push({ taille: taille.nom, echec: entree.echec, constats: constater(constatsModerateur(noms), { join: lectureDuJoin(entree.join) }) })
        continue
      }
      await page.waitForTimeout(600)
      const lectures = await lire(page, entree.join)
      await capturerLesDeuxThemes(page, taille)
      resultats.push({ taille: taille.nom, echec: null, constats: constater(constatsModerateur(noms), lectures) })
    } catch (erreur) {
      await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
      resultats.push({ taille: taille.nom, echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] })
    }
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'moderateur-explicite.json'), JSON.stringify({ montage, resultats, reseau }, null, 2))
const { markdown, vert } = resumeModerateur(resultats)
writeFileSync(join(sortie, 'moderateur-explicite.md'), markdown)
console.log(markdown)
if (!vert) console.log(`Appels visio du coordinateur :\n${reseau.join('\n')}`)
process.exit(vert ? 0 : 1)

// lms_backend#1926 — la gestion entre avec le jeton de SON choix. Le coordinateur participe déjà à une visio EN COURS de
// l'enseignant 1, sans Captation. À l'ouverture de l'application, la reprise du produit (VisioRoom : `visio/active`,
// puis le vrai `join`) lui propose la fenêtre « Rejoindre le cours ». Ce premier `join` part AVANT la fenêtre : son jeton
// ne connaît pas le choix qui y sera fait.
// - Grand écran : il COCHE sa Captation puis rejoint. Le jeton monté doit le faire modérateur (`moderator: "true"`).
// - Téléphone (après rechargement, sa Captation désormais accordée) : il la DÉCOCHE puis rejoint. Le jeton monté doit le
//   faire simple participant (`moderator: "false"`).
// À chaque taille, la fenêtre de la gestion dit ce que fait sa Captation (phrase validée). Puis la salle simulée émet le
// démarrage de l'enregistrement : avec sa Captation, il a le panneau de modération ; sans elle, aucun outil (constat
// négatif). Clair et sombre.
//
// LIMITE DÉCLARÉE : aucun serveur Jitsi en CI. Le constructeur `JitsiMeetExternalAPI` est l'ESPION de #897
// (FAUX_JITSI_ESPION), qui consigne chaque jeton monté ; on lit le claim que la salle a REÇU, pas un vrai rôle Jitsi.
// Tout le reste est réel : `visio/active`, `join`, `visio/consent`.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, la séance de e2e/gestion-jeton-choisi.php, le dossier de sortie.
// Sorties : gestion-jeton-choisi.json, gestion-jeton-choisi.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-gestion-jeton-choisi.mjs <jeu.json> <gestion-jeton-choisi-seance.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { FAUX_JITSI_ESPION } from './parler-en-salle.mjs'
import {
  constater, constatsGestion, lectureDesOutils, lectureDuJeton, resumeGestion,
} from './gestion-jeton-choisi.mjs'

const [fichierJeu, fichierSeance, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeance || !sortie) {
  console.error('usage : parcours-gestion-jeton-choisi.mjs <jeu.json> <gestion-jeton-choisi-seance.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const montage = JSON.parse(readFileSync(fichierSeance, 'utf8'))
const seanceId = montage.seance.id
const dossier = join(sortie, 'captures', 'gestion-jeton')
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

/**
 * Une entrée : un chargement complet de sa page des séances ; la reprise propose la fenêtre ; la Captation est mise dans
 * l'état voulu ; « Rejoindre le cours ». Rend les lectures (phrase de la fenêtre, jeton monté) ou la raison d'un échec.
 */
async function entrer(page, cocher) {
  const joinLu = page.waitForResponse((r) => r.request().method() === 'POST'
    && new URL(r.url()).pathname.endsWith(`/seances/${seanceId}/join`), { timeout: ATTENTE }).catch(() => null)
  // La fenêtre de la gestion relit son consentement au serveur (absent d'un front plus ancien : 5 s au plus).
  const consentementLu = page.waitForResponse((r) => r.request().method() === 'GET'
    && new URL(r.url()).pathname.endsWith('/visio/consent'), { timeout: 5000 }).catch(() => null)
  await page.goto(`${BASE}/coordinateur/seances`, { waitUntil: 'domcontentloaded' })
  if (!(await joinLu)) return { echec: `la reprise n’a pas appelé join pour la séance ${seanceId}` }
  const choix = page.getByRole('dialog', { name: 'Comment souhaitez-vous suivre ?' })
  if (!(await choix.waitFor({ timeout: ATTENTE }).then(() => true, () => false))) return { echec: 'la fenêtre n’a pas paru' }

  await consentementLu
  const captation = choix.locator('.consent__item', { hasText: 'Captation' }).first()
  const phrase = ((await captation.innerText().catch(() => '')) || '').replace(/\s+/g, ' ')
  const caseACocher = captation.locator('input[type="checkbox"]')
  if ((await caseACocher.isChecked()) !== cocher) await caseACocher.setChecked(cocher)
  await page.waitForTimeout(300)

  await choix.getByRole('button', { name: 'Rejoindre le cours' }).click()
  const ouverte = await page.getByRole('button', { name: 'Quitter le cours' })
    .waitFor({ timeout: ATTENTE }).then(() => true, () => false)
  if (!ouverte) return { echec: 'la salle ne s’est pas ouverte', lectures: { phrase } }
  await page.waitForTimeout(600)
  const jetons = await page.evaluate(() => window.__jetonsJitsi ?? [])
  return { echec: null, lectures: { phrase, jeton: lectureDuJeton(jetons), outils: await outilsPendantLEnregistrement(page) } }
}

/**
 * Ce que fait Jicofo : la jonction, puis l'enregistrement qui démarre. Le modérateur relit la politique et voit le
 * panneau ; un simple participant, rien. Rend la lecture des outils de modération.
 */
async function outilsPendantLEnregistrement(page) {
  await page.evaluate(() => window.__emettreJitsi('videoConferenceJoined', { roomName: 'e2e' }))
  await page.evaluate(() => window.__emettreJitsi('recordingStatusChanged', { on: true, mode: 'file' }))
  await page.locator('.moderation-en-salle').first().waitFor({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(800)
  return lectureDesOutils(await page.locator('.moderation-en-salle').count())
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
/** Les appels visio de la page du coordinateur (méthode, chemin, statut) : le diagnostic d'un rouge. */
const reseau = []

/**
 * Une taille, dans SA session : un rechargement de la salle envoie la sortie (balise de départ) et ferme la
 * participation, si bien que la reprise ne rouvrirait rien. Chaque taille ouvre donc une session neuve, puis remet la
 * participation du coordinateur en cours par le vrai `join` de son compte (idempotent), avant que la page ne charge.
 */
async function uneTaille(taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  try {
    await contexte.addInitScript(FAUX_JITSI_ESPION)
    const page = await contexte.newPage()
    page.on('response', (r) => {
      const chemin = new URL(r.url()).pathname
      if (chemin.includes('/visio') || chemin.includes(`/seances/${seanceId}/`)) reseau.push(`${taille.nom} ${r.request().method()} ${chemin} ${r.status()}`)
    })
    const { connecte, alerte } = await connecter(page, BASE, montage.coordinateur ?? jeu.comptes.coordinateur, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return { taille: taille.nom, echec: `connexion refusée : ${alerte}`, constats: [] }
    const statut = await page.evaluate(async (id) => (await fetch(`/api/lms/seances/${id}/join`, {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: `Bearer ${sessionStorage.getItem('token')}` },
    })).status, seanceId)
    if (statut !== 200) return { taille: taille.nom, echec: `participation non remise en cours : join HTTP ${statut}`, constats: [] }
    try {
      const { echec, lectures = {} } = await entrer(page, taille.nom === 'grand')
      if (!echec) await capturerLesDeuxThemes(page, taille)
      return { taille: taille.nom, echec, constats: constater(constatsGestion(taille.nom), lectures) }
    } catch (erreur) {
      await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
      return { taille: taille.nom, echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] }
    }
  } finally {
    await contexte.close()
  }
}

try {
  for (const taille of TAILLES) resultats.push(await uneTaille(taille))
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'gestion-jeton-choisi.json'), JSON.stringify({ montage, resultats, reseau }, null, 2))
const { markdown, vert } = resumeGestion(resultats)
writeFileSync(join(sortie, 'gestion-jeton-choisi.md'), markdown)
console.log(markdown)
if (!vert) console.log(`Appels visio du coordinateur :\n${reseau.join('\n')}`)
process.exit(vert ? 0 : 1)

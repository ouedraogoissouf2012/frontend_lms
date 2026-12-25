// #900 — au téléphone, la barre du haut de la salle de visio ne doit plus écraser ses commandes. L'enseignant 1 entre
// dans une visio EN COURS par le chemin du produit (« Mes séances », la carte, « Rejoindre », le choix du mode). La
// salle simulée émet la jonction puis le démarrage de l'enregistrement : la barre porte alors tout ce qu'elle peut
// porter (le titre, « Enregistrement en cours », « Arrêter l'enregistrement », « Quitter le cours »).
// À 1920, puis à 390 (la même page, redimensionnée), le parcours MESURE chaque bouton, sans rien faire défiler :
// entier dans l'écran, texte non coupé (scrollWidth/scrollHeight contre clientWidth/clientHeight), non recouvert
// (`elementFromPoint` en son centre), et au téléphone une cible d'au moins 44 × 44 px ; les deux boutons ne se
// chevauchent pas. #887 : le texte de chacun sur son fond, en clair puis en sombre (contraste WCAG ≥ 4,5:1,
// e2e/contraste-demarrer.mjs). Captures clair/sombre, mêmes noms avant/après (`captures/barre-de-la-salle/barre_<taille>_<thème>.png`).
//
// LIMITES DÉCLARÉES : aucun serveur Jitsi en CI, le constructeur `JitsiMeetExternalAPI` est l'espion de #897. L'écriture
// du miroir d'enregistrement (`recording/start`, `recording/stop`) est interceptée et rendue réussie : seule la barre est
// mesurée, et la plateforme n'admet qu'un enregistrement actif. Si l'enseignant participe déjà à une autre visio (un pas
// précédent), la reprise du produit rouvre son choix du mode : la barre mesurée est alors celle de cette salle-là.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, la séance de e2e/barre-de-la-salle.php, le dossier de sortie.
// Sorties : barre-de-la-salle.json, barre-de-la-salle.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-barre-de-la-salle.mjs <jeu.json> <barre-de-la-salle-seance.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { bouton } from './gestes.mjs'
import { TAILLES } from './formulaires.mjs'
import { FAUX_JITSI_ESPION } from './parler-en-salle.mjs'
import {
  CIBLE_MIN_PX, LIBELLE_QUITTER, constater, constatsBarre, lectureDuBouton, lectureDuChevauchement, lectureDuLibelle,
  resumeBarre,
} from './barre-de-la-salle.mjs'
import { constatsContrasteSalle, lectureDuContraste } from './contraste-demarrer.mjs'

const [fichierJeu, fichierSeance, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeance || !sortie) {
  console.error('usage : parcours-barre-de-la-salle.mjs <jeu.json> <barre-de-la-salle-seance.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seance = JSON.parse(readFileSync(fichierSeance, 'utf8'))
const dossier = join(sortie, 'captures', 'barre-de-la-salle')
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
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `barre_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const vueDe = (page) => page.evaluate(() => ({ largeur: window.innerWidth, hauteur: window.innerHeight }))

/** Un bouton tel qu'il est À CET INSTANT : rectangle, contenu, boîte, recouvrement en son centre. */
const mesurer = (cible) => cible.evaluate((e) => {
  const r = e.getBoundingClientRect()
  const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  return {
    rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height },
    contenu: { largeur: e.scrollWidth, hauteur: e.scrollHeight },
    boite: { largeur: e.clientWidth, hauteur: e.clientHeight },
    couvert: !(dessus && (dessus === e || e.contains(dessus))),
  }
}).catch(() => null)

/** #887 : la couleur calculée d'un élément et les fonds calculés sous lui, de lui vers la racine. */
const lireLesCouleurs = (cible) => cible.evaluate((e) => {
  const fonds = []
  for (let n = e; n && n.nodeType === 1; n = n.parentElement) fonds.push(getComputedStyle(n).backgroundColor)
  return { couleur: getComputedStyle(e).color, fonds }
}).catch(() => null)

/** #887 : le contraste des deux boutons, en clair puis en sombre. */
async function lireLesContrastes(page, arreter, quitter) {
  const lectures = {}
  for (const [theme, sombre] of [['Clair', false], ['Sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    lectures[`salleArreter${theme}`] = lectureDuContraste(await lireLesCouleurs(arreter))
    lectures[`salleQuitter${theme}`] = lectureDuContraste(await lireLesCouleurs(quitter))
  }
  await basculer(page, false)
  return lectures
}

/** La salle, par la carte (« Rejoindre ») ou par la reprise du produit, puis le choix du mode. */
async function entrerDansLaSalle(page) {
  await page.goto(`${BASE}/teacher/seances`, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  const choix = page.getByRole('dialog', { name: 'Comment souhaitez-vous suivre ?' })
  if (!(await choix.waitFor({ timeout: 5000 }).then(() => true, () => false))) {
    const carte = page.locator('.seance-card', { hasText: seance.plage }).first()
    if (!(await carte.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
      return `carte de la visio en cours (${seance.plage}) introuvable sur /teacher/seances`
    }
    await bouton(carte, 'Rejoindre').click()
  }
  if (!(await choix.waitFor({ timeout: ATTENTE }).then(() => true, () => false))) return 'le choix du mode n’a pas paru'
  await choix.getByRole('button', { name: 'Rejoindre le cours' }).click()
  const quitter = page.getByRole('button', { name: LIBELLE_QUITTER })
  return (await quitter.waitFor({ timeout: ATTENTE }).then(() => true, () => false)) ? null : 'la salle ne s’est pas ouverte'
}

/** La barre, mesurée à la taille courante. */
async function lireLaBarre(page, taille) {
  await page.waitForTimeout(800)
  const vue = await vueDe(page)
  const barre = page.locator('.visio-room').first()
  const arreter = barre.locator('.visio-room__record').first()
  const quitter = barre.getByRole('button', { name: LIBELLE_QUITTER }).first()
  const mArreter = await mesurer(arreter)
  const mQuitter = await mesurer(quitter)
  const options = { cible: taille.nom === 'grand' ? 0 : CIBLE_MIN_PX }
  return {
    libelleArreter: lectureDuLibelle(await arreter.innerText().catch(() => '')),
    arreter: lectureDuBouton(mArreter, vue, options),
    quitter: lectureDuBouton(mQuitter, vue, options),
    chevauchement: lectureDuChevauchement(mArreter?.rect, mQuitter?.rect),
    ...(await lireLesContrastes(page, arreter, quitter)),
    mesures: { vue, arreter: mArreter, quitter: mQuitter },
  }
}

/** Les constats de #900, puis ceux du contraste des boutons (#887). */
const constatsDe = (taille) => [...constatsBarre(taille), ...constatsContrasteSalle()]

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  const [premiere] = TAILLES
  const contexte = await navigateur.newContext({ viewport: { width: premiere.width, height: premiere.height } })
  await contexte.addInitScript(FAUX_JITSI_ESPION)
  // Le miroir d'enregistrement n'écrit pas : seule la barre est mesurée (limite déclarée).
  await contexte.route(/\/api\/lms\/seances\/\d+\/recording\/(start|stop)$/, (r) => r.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }),
  }))
  const page = await contexte.newPage()
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.enseignant, process.env.E2E_MOT_DE_PASSE)
  let echecCommun = connecte ? null : `connexion refusée : ${alerte}`
  if (!echecCommun) {
    try {
      echecCommun = await entrerDansLaSalle(page)
      if (!echecCommun) {
        // Ce que ferait Jicofo : la jonction, puis l'enregistrement qui démarre (Jibri).
        await page.evaluate(() => window.__emettreJitsi('videoConferenceJoined', { roomName: 'e2e' }))
        await page.evaluate(() => window.__emettreJitsi('recordingStatusChanged', { on: true, mode: 'file' }))
      }
    } catch (erreur) {
      echecCommun = `erreur du parcours : ${journalDeLErreur(erreur)}`
    }
  }
  for (const taille of TAILLES) {
    if (echecCommun) {
      resultats.push({ taille: taille.nom, echec: echecCommun, constats: constater(constatsDe(taille.nom), {}) })
      continue
    }
    try {
      await page.setViewportSize({ width: taille.width, height: taille.height })
      const { mesures, ...lectures } = await lireLaBarre(page, taille)
      await capturerLesDeuxThemes(page, taille)
      resultats.push({ taille: taille.nom, echec: null, lectures, mesures, constats: constater(constatsDe(taille.nom), lectures) })
    } catch (erreur) {
      await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
      resultats.push({ taille: taille.nom, echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] })
    }
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'barre-de-la-salle.json'), JSON.stringify({ seance, resultats }, null, 2))
const { markdown, vert } = resumeBarre(resultats)
writeFileSync(join(sortie, 'barre-de-la-salle.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

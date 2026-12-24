// #897 — parler en salle. L'enseignant 1 entre dans la salle d'une visio EN COURS (le vrai `join`). La salle simulée émet
// la jonction puis le démarrage de l'enregistrement (`recordingStatusChanged`, comme Jicofo) : le front relit la
// politique servie (`GET …/recording`) et la fait appliquer par l'API de la salle ; le panneau du modérateur liste les
// apprenants présents, avec « Donner la parole » pour ceux qui ont accordé Captation et Diffusion. La parole est donnée
// à C ; A retire sa Diffusion (son propre compte, la vraie route), puis le modérateur la lui donne : le refus 422 est lu
// à l'écran. L'arrêt de l'enregistrement défait les consignes. Grand écran et téléphone, clair et sombre.
//
// UNE séance, jouée aux deux tailles : la plateforme n'admet qu'un enregistrement actif, et un enregistrement arrêté le
// reste tant que Jibri ne l'a pas livré. À toute taille sauf la dernière, l'arrêt envoyé au serveur par le miroir
// (`recording/stop`) est donc intercepté et rendu réussi : l'enregistrement reste en cours pour la taille suivante, qui
// le retrouve à son démarrage (le serveur rend l'enregistrement actif). L'arrêt de la dernière taille est réel.
//
// LIMITE DÉCLARÉE : aucun serveur Jitsi en CI. Le constructeur `JitsiMeetExternalAPI` est un ESPION (FAUX_JITSI_ESPION) :
// on vérifie les APPELS à l'API de la salle, pas un vrai Jitsi. Tout le reste est réel : `join`, `recording/start`,
// `recording`, `recording/intervenants`, `visio/consent`.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, les séances de e2e/parler-en-salle.php, le dossier de sortie.
// Sorties : parler-en-salle.json, parler-en-salle.md, captures. Code de sortie 1 dès qu'un constat attendu manque.
//
// Usage : node e2e/parcours-parler-en-salle.mjs <jeu.json> <parler-en-salle-seances.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { bouton } from './gestes.mjs'
import { TAILLES } from './formulaires.mjs'
import {
  FAUX_JITSI_ESPION, constater, constatsParler, lectureDesBoutons, lectureDesCommandes, resumeParler,
} from './parler-en-salle.mjs'

const [fichierJeu, fichierSeances, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeances || !sortie) {
  console.error('usage : parcours-parler-en-salle.mjs <jeu.json> <parler-en-salle-seances.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seances = JSON.parse(readFileSync(fichierSeances, 'utf8'))
const noms = { A: seances.apprenants.A.nom, B: seances.apprenants.B.nom, C: seances.apprenants.C.nom }
const dossier = join(sortie, 'captures', 'parler')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const MOT_DE_PASSE = process.env.E2E_MOT_DE_PASSE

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

const texteDe = async (locator) => (await locator.allInnerTexts().catch(() => [])).join(' ').replace(/\s+/g, ' ')
const appelsJitsi = (page) => page.evaluate(() => window.__appelsJitsi ?? [])

/** Un dépôt de consentement par le compte lui-même (la vraie route), depuis sa propre session. */
async function deposer(navigateur, email, choix) {
  const contexte = await navigateur.newContext()
  try {
    const page = await contexte.newPage()
    const { connecte, alerte } = await connecter(page, BASE, email, MOT_DE_PASSE)
    if (!connecte) return `connexion de ${email} refusée : ${alerte}`
    const statut = await page.evaluate(async (c) => {
      const r = await fetch('/api/lms/visio/consent', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.getItem('token')}` },
        body: JSON.stringify(c),
      })
      return r.status
    }, choix)
    return statut === 200 ? null : `dépôt du consentement de ${email} : HTTP ${statut}`
  } finally {
    await contexte.close()
  }
}

/**
 * La salle de la séance ouverte par la carte (« Rejoindre »), puis le choix du mode. À la taille suivante, l'enseignant
 * participe déjà : la reprise du produit (VisioRoom, `visio/active` puis `join`) rouvre d'elle-même le choix du mode,
 * qui recouvre la carte. On le prend alors tel quel.
 */
async function entrerDansLaSalle(page, seance) {
  await page.goto(`${BASE}/teacher/seances`, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  const choix = page.getByRole('dialog', { name: 'Comment souhaitez-vous suivre ?' })
  // La reprise attend `visio/active` puis `join` : quelques secondes au plus après le chargement.
  if (!(await choix.waitFor({ timeout: 5000 }).then(() => true, () => false))) {
    const carte = page.locator('.seance-card', { hasText: seance.plage }).first()
    if (!(await carte.waitFor({ state: 'visible', timeout: ATTENTE }).then(() => true, () => false))) {
      return `carte de la visio en cours (${seance.plage}) introuvable sur /teacher/seances`
    }
    await bouton(carte, 'Rejoindre').click()
  }
  if (!(await choix.waitFor({ timeout: ATTENTE }).then(() => true, () => false))) return 'le choix du mode n’a pas paru après « Rejoindre »'
  await choix.getByRole('button', { name: 'Rejoindre le cours' }).click()
  const quitter = page.getByRole('button', { name: 'Quitter le cours' })
  return (await quitter.waitFor({ timeout: ATTENTE }).then(() => true, () => false)) ? null : 'la salle ne s’est pas ouverte'
}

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

const ligneDe = (page, nom) => page.locator('.moderation-en-salle__apprenant', { hasText: nom }).first()

/** Une taille : entrer, démarrer l'enregistrement, lire, donner la parole, voir le refus, arrêter. */
async function parcourir(navigateur, taille, derniere) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  await contexte.addInitScript(FAUX_JITSI_ESPION)
  const page = await contexte.newPage()
  const seance = seances.seance
  if (!derniere) {
    await page.route(`**/api/lms/seances/${seance.id}/recording/stop`, (r) => r.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }),
    }))
  }
  const lectures = {}
  const echec = (raison) => ({ echec: raison, constats: constater(constatsParler(noms), lectures) })
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.enseignant, MOT_DE_PASSE)
    if (!connecte) return echec(`connexion refusée : ${alerte}`)
    const refus = await entrerDansLaSalle(page, seance)
    if (refus) return echec(refus)

    // Ce que ferait Jicofo : la jonction, puis l'enregistrement qui démarre (Jibri).
    await page.evaluate(() => window.__emettreJitsi('videoConferenceJoined', { roomName: 'e2e' }))
    const statutLu = page.waitForResponse((r) => r.request().method() === 'GET' && new URL(r.url()).pathname.endsWith(`/seances/${seance.id}/recording`), { timeout: ATTENTE }).catch(() => null)
    await page.evaluate(() => window.__emettreJitsi('recordingStatusChanged', { on: true, mode: 'file' }))
    await statutLu
    await page.locator('.moderation-en-salle__apprenant').first().waitFor({ timeout: ATTENTE }).catch(() => {})
    await page.waitForTimeout(600)

    lectures.appliquees = lectureDesCommandes(await appelsJitsi(page))
    lectures.panneau = await texteDe(page.locator('.moderation-en-salle'))
    lectures.boutons = lectureDesBoutons(await lireLesLignes(page))
    await capturerLesDeuxThemes(page, 'salle', taille)

    const donnerC = ligneDe(page, noms.C).getByRole('button', { name: 'Donner la parole' })
    if (await donnerC.count()) {
      await donnerC.click()
      await page.waitForTimeout(800)
    }
    lectures.donnee = await texteDe(ligneDe(page, noms.C))

    const retrait = await deposer(navigateur, seances.apprenants.A.email, { captation: true, diffusion: false, reutilisation: false })
    if (retrait) return echec(retrait)
    const donnerA = ligneDe(page, noms.A).getByRole('button', { name: 'Donner la parole' })
    if (await donnerA.count()) {
      await donnerA.click()
      await page.waitForTimeout(800)
    }
    lectures.refus = await texteDe(ligneDe(page, noms.A).locator('[role="alert"]'))
    await capturerLesDeuxThemes(page, 'refus', taille)

    const avantArret = (await appelsJitsi(page)).length
    await page.evaluate(() => window.__emettreJitsi('recordingStatusChanged', { on: false, mode: 'file' }))
    await page.waitForTimeout(1200)
    lectures.defaites = lectureDesCommandes((await appelsJitsi(page)).slice(avantArret))

    // A retrouve sa Diffusion : la taille suivante part du même état.
    const remise = await deposer(navigateur, seances.apprenants.A.email, { captation: true, diffusion: true, reutilisation: false })
    if (remise) return echec(remise)
    return { echec: null, constats: constater(constatsParler(noms), lectures) }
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
  for (const [rang, taille] of TAILLES.entries()) {
    let resultat
    try {
      resultat = { taille: taille.nom, ...(await parcourir(navigateur, taille, rang === TAILLES.length - 1)) }
    } catch (erreur) {
      resultat = { taille: taille.nom, echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] }
    }
    resultats.push(resultat)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'parler-en-salle.json'), JSON.stringify({ seances, resultats }, null, 2))
const { markdown, vert } = resumeParler(resultats)
writeFileSync(join(sortie, 'parler-en-salle.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

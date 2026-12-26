// #913 (R5', lms_backend#1958) — la séance facultative, de la case de l'enseignant au badge de l'apprenant. Sur le jeu
// de e2e/ecole-lms.ps1 (école AUTONOME : l'enseignant 1 enseigne les Mathématiques en « 6e A E2E », la classe de
// l'apprenant 1), à 1920 puis à 390 :
// 1. l'enseignant 1, sur « Mes séances », ouvre « Nouvelle séance » : la case « Séance facultative », non cochée ;
// 2. il crée une séance case cochée, puis une séance ordinaire (case laissée) : la requête `POST …/lms/seances` et la
//    réponse du serveur (`data.facultative`) sont lues pour chacune ;
// 3. sa liste rechargée : « Facultatif » sur la carte de la seule séance facultative ;
// 4. l'apprenant 1 ouvre les deux séances depuis son emploi du temps (au grand écran, la fenêtre de la grille ; au
//    téléphone, la fiche ouverte depuis la liste) : le badge sur la facultative, rien sur l'ordinaire.
// Créneaux d'aujourd'hui (minutes depuis maintenant), distincts par taille et sans chevauchement : aucun conflit
// d'horaire. Après chaque création, la case « Activer la visio maintenant » est décochée avant « Terminer » : rien
// d'autre n'est écrit. Captures `captures/seance-facultative/<étape>_<taille>.png`, mêmes noms avant/après.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, le dossier de sortie.
// Sorties : seance-facultative.json, seance-facultative.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-seance-facultative.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { saisieDans } from './suite-creation.mjs'
import { BADGE, LIBELLE_CASE, constater, resumeSeanceFacultative } from './seance-facultative.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-seance-facultative.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'seance-facultative')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const COURT = 5000
const CAPTURE = Object.freeze({ fullPage: true, animations: 'disabled' })
const CRENEAUX = Object.freeze({
  grand: Object.freeze({ facultative: 127, ordinaire: 151 }),
  telephone: Object.freeze({ facultative: 175, ordinaire: 199 }),
})
const DUREE = 19

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const visible = (loc, timeout = ATTENTE) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false)
const chemin = (url) => new URL(url).pathname
const estCreation = (r) => r.request().method() === 'POST' && chemin(r.url()).endsWith('/lms/seances')
const compterLeBadge = (lieu) => lieu.getByText(BADGE, { exact: true }).count()
/** `facultative` du corps JSON de la requête, ou undefined (corps illisible ou champ absent). */
function facultativeEnvoyee(requete) {
  try {
    return requete.postDataJSON()?.facultative
  } catch {
    return undefined
  }
}
const capturer = (page, etape, taille) => page.screenshot({ path: join(dossier, `${etape}_${taille.nom}.png`), ...CAPTURE })

/** Le créneau à `dans` minutes, à l'heure du navigateur : saisies du formulaire, heure de la grille, plage de la liste. */
async function creneau(page, dans) {
  const maintenant = new Date(await page.evaluate(() => Date.now()))
  const decalage = await page.evaluate(() => new Date().getTimezoneOffset())
  const debut = saisieDans(maintenant, dans, decalage)
  const fin = saisieDans(maintenant, dans + DUREE, decalage)
  return { debut, fin, heure: debut.slice(11, 16), plage: `${debut.slice(11, 16)} - ${fin.slice(11, 16)}` }
}

/** Après la création : la visio n'est pas activée, puis « Terminer ». Un refus laisse le formulaire : « Annuler ». */
async function fermer(fenetre) {
  const activer = fenetre.getByLabel('Activer la visio maintenant')
  if (await visible(activer, COURT)) await activer.uncheck()
  const terminer = fenetre.getByRole('button', { name: 'Terminer', exact: true })
  if (await visible(terminer, COURT)) return terminer.click()
  return fenetre.getByRole('button', { name: 'Annuler' }).click()
}

/**
 * « Nouvelle séance » rempli et envoyé : la 6e A et les Mathématiques du jeu, la case cochée si `facultative` (et si
 * elle est offerte). Rend l'id créé, ce que la requête a envoyé et ce que le serveur a rendu.
 */
async function creer(page, { titre, facultative, plage, taille, lectures }) {
  await page.getByRole('button', { name: 'Nouvelle séance' }).first().click()
  const fenetre = page.locator('.modal-container').last()
  await visible(fenetre.getByLabel('Classe', { exact: true }))
  await fenetre.getByLabel('Classe', { exact: true }).selectOption(String(jeu.classes[0]))
  await fenetre.getByLabel('Matière', { exact: true }).selectOption(String(jeu.matieres[0]))
  await fenetre.getByLabel('Titre', { exact: true }).fill(titre)
  await fenetre.getByLabel('Début', { exact: true }).fill(plage.debut)
  await fenetre.getByLabel('Fin (facultative)', { exact: true }).fill(plage.fin)
  const caseFacultative = fenetre.getByLabel(LIBELLE_CASE, { exact: true })
  const offerte = await visible(caseFacultative, COURT)
  if (facultative) {
    lectures.caseOfferte = offerte ? `visible, ${(await caseFacultative.isChecked()) ? 'cochée' : 'non cochée'}` : 'case absente du formulaire'
    if (offerte) await caseFacultative.check()
    await capturer(page, 'formulaire', taille)
  }
  const reponse = page.waitForResponse(estCreation, { timeout: ATTENTE }).catch(() => null)
  await fenetre.getByRole('button', { name: 'Créer la séance' }).click()
  const r = await reponse
  const envoye = r ? facultativeEnvoyee(r.request()) : undefined
  const corps = r ? await r.json().catch(() => null) : null
  await page.waitForTimeout(600)
  await fermer(fenetre)
  await attendreRendu(page)
  return { id: corps?.data?.id ?? null, envoye: envoye === undefined ? 'absent' : envoye, rendu: corps?.data?.facultative, statut: r?.status() ?? null }
}

/** Le badge compté sur la carte d'une séance de la liste, ou null si la carte n'est pas lue. */
async function compterSurLaCarte(page, id) {
  const carte = page.locator(`.seance-card[data-seance-id="${id}"]`)
  return (await visible(carte)) ? compterLeBadge(carte) : null
}

/** Au grand écran : la séance de la grille (par son heure), sa fenêtre ; le badge compté dans la fenêtre. */
async function lireLaFenetre(page, plage, etape, taille) {
  const evenement = page.locator('.calendrier-lms .event-item', { hasText: plage.heure }).first()
  if (!(await visible(evenement))) return null
  await evenement.click()
  const fenetre = page.locator('.calendar-event-modal-container')
  if (!(await visible(fenetre))) return null
  await page.waitForTimeout(500)
  const compte = await compterLeBadge(fenetre)
  await capturer(page, etape, taille)
  await page.keyboard.press('Escape')
  await fenetre.waitFor({ state: 'hidden', timeout: COURT }).catch(() => {})
  return compte
}

/**
 * Au téléphone : la séance de la liste (par sa plage), sa fiche ; le badge compté sur la fiche, une fois CHARGÉE (son
 * titre affiché) : `.seance-details` paraît dès le chargeur, et un compte pris avant ne dit rien (relevé du 26/12).
 */
async function lireLaFiche(page, plage, { id, titre }, etape, taille) {
  await page.goto(`${BASE}/student/schedule`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  const element = page.locator('.agenda-item', { hasText: plage.plage }).first()
  if (!(await visible(element))) return null
  await element.click()
  const ouverte = await page.waitForURL((u) => u.pathname === `/seances/${id}`, { timeout: ATTENTE }).then(() => true, () => false)
  const fiche = page.locator('.seance-details')
  if (!ouverte || !(await visible(fiche.getByRole('heading', { level: 1, name: titre })))) return null
  await attendreRendu(page)
  const compte = await compterLeBadge(fiche)
  await capturer(page, etape, taille)
  return compte
}

async function parcourir(enseignant, apprenant, taille, lectures) {
  await enseignant.setViewportSize({ width: taille.width, height: taille.height })
  await apprenant.setViewportSize({ width: taille.width, height: taille.height })
  await enseignant.goto(`${BASE}/teacher/seances`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(enseignant)
  const plages = {
    facultative: await creneau(enseignant, CRENEAUX[taille.nom].facultative),
    ordinaire: await creneau(enseignant, CRENEAUX[taille.nom].ordinaire),
  }
  const titres = { facultative: `Facultative ${taille.nom} E2E`, ordinaire: `Obligatoire ${taille.nom} E2E` }
  lectures.facultative = await creer(enseignant, { titre: titres.facultative, facultative: true, plage: plages.facultative, taille, lectures })
  lectures.ordinaire = await creer(enseignant, { titre: titres.ordinaire, facultative: false, plage: plages.ordinaire, taille, lectures })
  const ratee = [lectures.facultative, lectures.ordinaire].find((l) => !Number.isInteger(l.id))
  if (ratee) return `une création a échoué (HTTP ${ratee.statut ?? 'aucune réponse'})`

  await enseignant.goto(`${BASE}/teacher/seances`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(enseignant)
  lectures.carteEnseignant = {
    facultative: await compterSurLaCarte(enseignant, lectures.facultative.id),
    ordinaire: await compterSurLaCarte(enseignant, lectures.ordinaire.id),
  }
  await capturer(enseignant, 'liste-enseignant', taille)

  if (taille.nom === 'grand') {
    await apprenant.goto(`${BASE}/student/schedule`, { waitUntil: 'domcontentloaded' })
    await attendreRendu(apprenant)
    lectures.apprenant = {
      facultative: await lireLaFenetre(apprenant, plages.facultative, 'apprenant-facultative', taille),
      ordinaire: await lireLaFenetre(apprenant, plages.ordinaire, 'apprenant-ordinaire', taille),
    }
  } else {
    lectures.apprenant = {
      facultative: await lireLaFiche(apprenant, plages.facultative, { id: lectures.facultative.id, titre: titres.facultative }, 'apprenant-facultative', taille),
      ordinaire: await lireLaFiche(apprenant, plages.ordinaire, { id: lectures.ordinaire.id, titre: titres.ordinaire }, 'apprenant-ordinaire', taille),
    }
  }
  return null
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  const enseignant = await (await navigateur.newContext()).newPage()
  const apprenant = await (await navigateur.newContext()).newPage()
  const connexionEnseignant = await connecter(enseignant, BASE, jeu.comptes.enseignant, process.env.E2E_MOT_DE_PASSE)
  const connexionApprenant = await connecter(apprenant, BASE, jeu.comptes.etudiant, process.env.E2E_MOT_DE_PASSE)
  for (const taille of TAILLES) {
    const lectures = {}
    let echec = null
    if (!connexionEnseignant.connecte) echec = `connexion de l’enseignant refusée : ${connexionEnseignant.alerte}`
    else if (!connexionApprenant.connecte) echec = `connexion de l’apprenant refusée : ${connexionApprenant.alerte}`
    if (!echec) {
      try {
        echec = await parcourir(enseignant, apprenant, taille, lectures)
      } catch (erreur) {
        echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
        await enseignant.screenshot({ path: join(dossier, `erreur-enseignant_${taille.nom}.png`), fullPage: true }).catch(() => {})
        await apprenant.screenshot({ path: join(dossier, `erreur-apprenant_${taille.nom}.png`), fullPage: true }).catch(() => {})
      }
    }
    resultats.push({ taille: taille.nom, echec, lectures, constats: constater(lectures) })
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'seance-facultative.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumeSeanceFacultative(resultats)
writeFileSync(join(sortie, 'seance-facultative.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

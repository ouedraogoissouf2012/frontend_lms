// #871 (lms_backend#1941, point 3) — la gestion choisit l'enseignant responsable d'une séance. Sur le couple monté par
// e2e/responsable-choisi.php (une classe neuve, deux éligibles : le formateur proposé et un invité en attente), l'admin
// puis le coordinateur, à 1920 puis à 390, sur « Séances » (/admin/seances) :
// 1. « Nouvelle séance », la classe et la matière : la liste lue au serveur, le champ prérempli par le proposé ;
//    l'admin choisit l'invité, le coordinateur garde le proposé ; « Créer la séance » : `responsable_id` envoyé et
//    rendu (créneau libre du jeu, un par compte et par taille) ;
// 2. « Modifier » le TP du jeu : prérempli par l'actuel ; l'invité, pris à ce créneau, rend le 409, dit lisiblement
//    (« Enregistrer quand même » n'est PAS cliqué) ; « Aucun (la gestion) » envoie null ; rouvert, l'actuel non éligible
//    est dit « (actuel) », et le formateur est remis ;
// 3. « Nouvelle séance » dont la requête est réécrite vers un enseignant non affecté : le 422 du serveur, dit
//    lisiblement, et la liste relue. Rien n'est créé.
// Puis l'enseignant, aux deux tailles : « Nouvelle séance » sans ce champ, sans lecture de la liste (rien n'est créé).
// Captures clair/sombre, mêmes noms avant/après : `captures/responsable-choisi/<étape>_<compte>_<taille>_<thème>.png`.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, la sortie de responsable-choisi.php, le dossier de sortie.
// Sorties : responsable-choisi.json, responsable-choisi.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-responsable-choisi.mjs <jeu.json> <prepare.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { LIBELLE_AUCUN, MARQUE_INVITATION, choixDuCompte, constater, resumeResponsableChoisi } from './responsable-choisi.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-responsable-choisi.mjs <jeu.json> <prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'responsable-choisi')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const COURT = 5000

const chemin = (url) => new URL(url).pathname
const CHAMP = '[data-test="responsable-prevu"]'
const estEligibles = (r) => r.request().method() === 'GET' && chemin(r.url()).endsWith('/lms/seances/responsables-eligibles')
// Une lecture DEMANDÉE par l'écran se compte à sa requête : une réponse servie par le cache n'émet pas toujours `response`.
const estLectureDemandee = (q) => q.method() === 'GET' && chemin(q.url()).endsWith('/lms/seances/responsables-eligibles')
const estEnvoi = (methode) => (r) => r.request().method() === methode && /\/lms\/seances(\/\d+)?$/.test(chemin(r.url()))
const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const visible = (loc, timeout = ATTENTE) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false)
const texteDe = async (loc, timeout = COURT) => ((await visible(loc, timeout)) ? (await loc.innerText()).replace(/\s+/g, ' ').trim() : null)

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)
/** La page en clair puis en sombre ; `cible` (le champ, ou les conflits) est d'abord amenée dans la fenêtre, qui défile. */
async function capturer(page, etape, compte, taille, cible = null) {
  if (cible) await cible.scrollIntoViewIfNeeded({ timeout: COURT }).catch(() => {})
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${etape}_${compte}_${taille.nom}_${theme}.png`), fullPage: true, animations: 'disabled' })
  }
  await basculer(page, false)
}

/** Le champ « Enseignant responsable » : ses libellés et celui qui est choisi, ou null. */
async function lireLeChamp(fenetre) {
  const champ = fenetre.locator('select[name="responsable"]')
  if (!(await visible(champ, COURT))) return null
  return champ.evaluate((s) => ({
    offertes: [...s.options].map((o) => o.text.replace(/\s+/g, ' ').trim()),
    choisi: s.selectedOptions[0]?.text.replace(/\s+/g, ' ').trim() ?? null,
  }))
}

/** Ce qui est parti et ce que le serveur a rendu, d'une réponse POST ou PUT. */
async function lireLEnvoi(reponse) {
  if (!reponse) return null
  const charge = reponse.request().postDataJSON() ?? {}
  const corps = await reponse.json().catch(() => null)
  return {
    envoye: Object.hasOwn(charge, 'responsable_id') ? charge.responsable_id : 'absent',
    statut: reponse.status(),
    rendu: corps?.data?.responsable_id ?? null,
    reason: corps?.reason ?? null,
  }
}

/**
 * « Comment souhaitez-vous suivre ? » peut s'ouvrir seule à l'arrivée (visio d'un autre pas, relevé au 1er APRÈS pour
 * le coordinateur) et couvrir la page : on n'y entre pas, « Ne pas rejoindre ».
 */
async function ecarterLaFenetreRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await visible(bouton, 2000)) {
    await bouton.click()
    await attendreRendu(page)
  }
}

async function allerAuxSeances(page) {
  await page.goto(`${BASE}/admin/seances`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await ecarterLaFenetreRejoindre(page)
  const filtre = page.locator('.filters-card select').filter({ has: page.locator(`option[value="${prepare.classe}"]`) }).first()
  if (await visible(filtre, COURT)) {
    await filtre.selectOption(String(prepare.classe))
    await attendreRendu(page)
  }
}

/** Ouvre « Nouvelle séance » et choisit le couple ; rend la fenêtre et la réponse de la liste. */
async function ouvrirLaCreation(page) {
  await page.getByRole('button', { name: 'Nouvelle séance' }).first().click()
  const fenetre = page.locator('.modal-container').last()
  await visible(fenetre.getByLabel('Classe', { exact: true }))
  const liste = page.waitForResponse(estEligibles, { timeout: ATTENTE }).catch(() => null)
  await fenetre.getByLabel('Classe', { exact: true }).selectOption(String(prepare.classe))
  await fenetre.getByLabel('Matière', { exact: true }).selectOption(String(prepare.matiere))
  const reponse = await liste
  await attendreRendu(page)
  return { fenetre, statut: reponse ? reponse.status() : null }
}

async function remplir(fenetre, titre, debut) {
  await fenetre.getByLabel('Titre', { exact: true }).fill(titre)
  await fenetre.getByLabel('Début', { exact: true }).fill(debut)
}

/** 1. La création : la liste, le prérempli, le choix du compte, l'envoi. */
async function creer(page, compte, taille, lectures) {
  await allerAuxSeances(page)
  const { fenetre, statut } = await ouvrirLaCreation(page)
  const champ = await lireLeChamp(fenetre)
  lectures.liste = { statut, offertes: champ?.offertes ?? null }
  lectures.prerempli = champ?.choisi ?? null
  const choix = choixDuCompte(compte, prepare)
  if (champ) await fenetre.locator('select[name="responsable"]').selectOption({ label: choix === prepare.invite ? `${choix.nom} ${MARQUE_INVITATION}` : choix.nom })
  await remplir(fenetre, `Séance responsable ${compte} ${taille.nom} E2E`, prepare.creneaux[compte][taille.nom])
  await capturer(page, 'creation', compte, taille, fenetre.locator(CHAMP))
  const envoi = page.waitForResponse(estEnvoi('POST'), { timeout: ATTENTE }).catch(() => null)
  await fenetre.getByRole('button', { name: 'Créer la séance' }).click()
  lectures.creation = await lireLEnvoi(await envoi)
  await fenetre.locator('[data-test="suite-terminer"]').click({ timeout: COURT }).catch(() => page.keyboard.press('Escape'))
  await attendreRendu(page)
}

/** Ouvre « Modifier » sur le TP du jeu ; rend la fenêtre, après la lecture de la liste. */
async function ouvrirLaModification(page) {
  await allerAuxSeances(page)
  const carte = page.locator(`.seance-card[data-seance-id="${prepare.seance.id}"]`)
  if (!(await visible(carte))) return null
  const liste = page.waitForResponse(estEligibles, { timeout: ATTENTE }).catch(() => null)
  await carte.getByRole('button', { name: 'Modifier' }).click()
  await liste
  await attendreRendu(page)
  return page.locator('.modal-container').last()
}

async function enregistrer(page, fenetre) {
  const envoi = page.waitForResponse(estEnvoi('PUT'), { timeout: ATTENTE }).catch(() => null)
  await fenetre.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  const lu = await lireLEnvoi(await envoi)
  await attendreRendu(page)
  return lu
}

/** 2. La modification : le prérempli, le 409, « Aucun (la gestion) », puis l'actuel et le retour au formateur. */
async function modifier(page, compte, taille, lectures) {
  const fenetre = await ouvrirLaModification(page)
  if (!fenetre) return `carte du TP ${prepare.seance.id} absente de « Séances »`
  lectures.modification = await lireLeChamp(fenetre)
  await capturer(page, 'modification', compte, taille, fenetre.locator(CHAMP))
  const champ = fenetre.locator('select[name="responsable"]')
  if (!lectures.modification) return null
  await champ.selectOption({ label: `${prepare.invite.nom} ${MARQUE_INVITATION}` })
  const conflit = await enregistrer(page, fenetre)
  lectures.conflit = {
    statut: conflit?.statut ?? null,
    message: await texteDe(fenetre.locator('.form-error')),
    conflits: await texteDe(fenetre.locator('.seance-conflits')),
  }
  await capturer(page, 'conflit', compte, taille, fenetre.locator('.seance-conflits'))
  await champ.selectOption({ label: LIBELLE_AUCUN })
  lectures.aucun = await enregistrer(page, fenetre)

  const rouverte = await ouvrirLaModification(page)
  const actuel = rouverte ? await lireLeChamp(rouverte) : null
  await capturer(page, 'actuel', compte, taille, rouverte?.locator(CHAMP))
  if (!actuel) return null
  await rouverte.locator('select[name="responsable"]').selectOption({ label: prepare.formateur.nom })
  lectures.retour = { choisi: actuel.choisi, ...(await enregistrer(page, rouverte)) }
  return null
}

/** 3. Le refus : la requête de création réécrite vers un enseignant non affecté ; le 422 du serveur, dit à l'écran. */
async function refuser(page, compte, taille, lectures) {
  await allerAuxSeances(page)
  let relectures = 0
  const compter = (q) => { if (estLectureDemandee(q)) relectures += 1 }
  page.on('request', compter)
  await page.route((url) => chemin(url.href).endsWith('/lms/seances'), (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    const charge = { ...(route.request().postDataJSON() ?? {}), responsable_id: prepare.hors_classe.id }
    return route.continue({ postData: JSON.stringify(charge) })
  })
  try {
    const { fenetre } = await ouvrirLaCreation(page)
    await remplir(fenetre, `Refus responsable ${compte} ${taille.nom} E2E`, prepare.creneaux[compte][taille.nom])
    const envoi = page.waitForResponse(estEnvoi('POST'), { timeout: ATTENTE }).catch(() => null)
    await fenetre.getByRole('button', { name: 'Créer la séance' }).click()
    const lu = await lireLEnvoi(await envoi)
    await attendreRendu(page)
    lectures.refus = {
      statut: lu?.statut ?? null,
      message: await texteDe(fenetre.locator('.form-error')),
      champ: await texteDe(fenetre.locator('[data-test="responsable-prevu"] .field-error')),
      relectures,
    }
    await capturer(page, 'refus', compte, taille, fenetre.locator(CHAMP))
    await fenetre.getByRole('button', { name: 'Annuler' }).click()
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    page.off('request', compter)
  }
}

/** L'enseignant : le formulaire sans le champ, sans lecture. Il est annulé : rien n'est envoyé. */
async function enseignant(page, taille, lectures) {
  let lues = 0
  const compter = (q) => { if (estLectureDemandee(q)) lues += 1 }
  page.on('request', compter)
  try {
    await page.goto(`${BASE}/teacher/seances`, { waitUntil: 'domcontentloaded' })
    await attendreRendu(page)
    await ecarterLaFenetreRejoindre(page)
    await page.getByRole('button', { name: 'Nouvelle séance' }).first().click()
    const fenetre = page.locator('.modal-container').last()
    const ouvert = await visible(fenetre.getByLabel('Classe', { exact: true }))
    if (ouvert) {
      await fenetre.getByLabel('Classe', { exact: true }).selectOption({ index: 2 }).catch(() => {})
      await fenetre.getByLabel('Matière', { exact: true }).selectOption({ index: 1 }).catch(() => {})
      await attendreRendu(page)
    }
    const champs = await fenetre.locator('select[name="responsable"], [data-test="responsable-prevu"]').count()
    await capturer(page, 'enseignant', 'enseignant', taille)
    lectures.enseignant = { ouvert, champs, lectures: lues }
    await fenetre.getByRole('button', { name: 'Annuler' }).click().catch(() => {})
  } finally {
    page.off('request', compter)
  }
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

async function parcourir(page, compte, taille, lectures) {
  await page.setViewportSize({ width: taille.width, height: taille.height })
  if (compte === 'enseignant') return enseignant(page, taille, lectures)
  await creer(page, compte, taille, lectures)
  const manque = await modifier(page, compte, taille, lectures)
  await refuser(page, compte, taille, lectures)
  return manque ?? null
}

const COMPTES = [['admin', jeu.comptes.admin], ['coordinateur', jeu.comptes.coordinateur], ['enseignant', jeu.comptes.enseignant]]
const navigateur = await chromium.launch()
const resultats = []
try {
  for (const [compte, identifiant] of COMPTES) {
    const page = await (await navigateur.newContext()).newPage()
    const { connecte, alerte } = await connecter(page, BASE, identifiant, process.env.E2E_MOT_DE_PASSE)
    for (const taille of TAILLES) {
      const lectures = {}
      let echec = connecte ? null : `connexion refusée : ${alerte}`
      if (!echec) {
        try {
          echec = (await parcourir(page, compte, taille, lectures)) ?? null
        } catch (erreur) {
          echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
          await page.screenshot({ path: join(dossier, `erreur_${compte}_${taille.nom}.png`), fullPage: true }).catch(() => {})
        }
      }
      resultats.push({ compte, taille: taille.nom, echec, lectures, constats: constater(lectures, { ...prepare, compte }) })
    }
    await page.context().close()
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'responsable-choisi.json'), JSON.stringify({ prepare, resultats }, null, 2))
const { markdown, vert } = resumeResponsableChoisi(resultats)
writeFileSync(join(sortie, 'responsable-choisi.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

// #869 (recette du 22/12, ENS01 à ENS08, T33 à T36) — ajouter un enseignant et gérer ses affectations, au rendu.
// L'admin de l'école LMS, sur /admin/enseignants, à 1920 puis à 390 :
//   1. la liste : « Ajouter un enseignant », des compteurs accordés, une carte qui dit ses affectations UNE fois et
//      offre « Gérer les affectations », la page qui dit où lire les heures et les séances ;
//   2. « Ajouter un enseignant » : la fenêtre de création, rôle Enseignant présélectionné, « Adresse e-mail », l'école
//      nommée, « Créer le compte et envoyer l'invitation » ; un enseignant FICTIF est créé (adresse unique) ;
//   3. « Affecter des matières et des classes » : les trois associations de la recette (p. 21) sur les classes et
//      matières du jeu (e2e/affectations-enseignant.php), dites avant validation, validées par « Affecter les 2
//      matières », relues sur le serveur ; rouverte sans changement, rien à valider (T34) ; un retrait laisse les deux
//      autres (T36) ;
//   4. ENS07 : la carte dit l'invitation en attente, puis « Compte activé » après l'activation par le lien de secours
//      (un navigateur neuf), et « Comptes activés » gagne un ;
//   5. ENS02 : la liste des utilisateurs dit « Adresse e-mail ».
// Captures clair et sombre, mêmes noms avant/après : `captures/affectations-enseignant/<étape>_<taille>_<thème>.png`.
//
// Usage : node e2e/parcours-affectations-enseignant.mjs <jeu.json> <affectations-enseignant.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { lireApi } from './fonctionnels.mjs'
import { appel, bouton } from './gestes.mjs'
import { cheminDuLien } from './parcours-creation-compte.mjs'
import {
  AFFECTER_MAINTENANT, AJOUTER, ANNONCE_TROIS, BOUTON_CREER, ETIQUETTE_COURRIEL, GERER, PLUS_TARD, constater,
  constatsAffectations, couplesAttendus, couplesDeLApi, ecartsDAccord, resumeAffectations,
} from './affectations-enseignant.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-affectations-enseignant.mjs <jeu.json> <affectations-enseignant.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const MOT_DE_PASSE = process.env.E2E_MOT_DE_PASSE
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const { web, bdd } = prepare.matieres
const { a, b } = prepare.classes
const attendus = couplesAttendus(prepare)
const dossier = join(sortie, 'captures', 'affectations-enseignant')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const API_ENSEIGNANTS = '/lms/enseignants?with_details=true'

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturer(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`), fullPage: true })
  }
  await basculer(page, false)
}

async function allerALaListe(page) {
  await page.goto(`${BASE}/admin/enseignants`, { waitUntil: 'domcontentloaded' })
  await page.locator('.enseignant-card, .empty-state').first().waitFor({ timeout: ATTENTE }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
}

const carte = (page, courriel) => page.locator('.enseignant-card', { hasText: courriel }).first()
const ligneDeMatiere = (fenetre, libelle) => fenetre.locator('fieldset', { has: fenetre.page().locator('legend', { hasText: libelle }) })
const couplesServeur = async (page, courriel) => (couplesDeLApi((await lireApi(page, API_ENSEIGNANTS)).corps, courriel) ?? ['aucune ligne']).join(' | ')
const valeurDuCompteur = async (page, cle) => Number((await page.locator(`[data-compteur="${cle}"] .stat-value`).innerText().catch(() => '')).replace(/\D/g, '')) || 0

async function lireLaListe(page) {
  const ajouter = page.getByRole('button', { name: AJOUTER, exact: true }).first()
  const actualiser = page.getByRole('button', { name: /Actualiser/ }).first()
  const [boiteA, boiteB] = await Promise.all([ajouter, actualiser].map((x) => x.boundingBox().catch(() => null)))
  const compteurs = await page.locator('[data-compteur]').evaluateAll((cartes) => cartes.map((c) => ({
    cle: c.dataset.compteur, valeur: c.querySelector('.stat-value')?.textContent.trim(), libelle: c.querySelector('.stat-label')?.textContent.trim(),
  })))
  const textes = await page.locator('.enseignant-card').allInnerTexts()
  return {
    ajouter: await ajouter.isVisible().catch(() => false),
    memeLigne: Boolean(boiteA && boiteB) && Math.abs((boiteA.y + boiteA.height / 2) - (boiteB.y + boiteB.height / 2)) < 4,
    accord: ecartsDAccord(compteurs),
    resumeUneFois: textes.length > 0 && textes.every((t) => (t.match(/\d+ matières?/g) ?? []).length <= 1 && (t.match(/\d+ classes?/g) ?? []).length <= 1),
    gerer: textes.length > 0 && (await page.getByRole('button', { name: GERER, exact: true }).count()) === textes.length,
    suivi: await page.locator('[data-test="ce-qui-est-suivi"]').innerText().catch(() => ''),
  }
}

async function lireLesUtilisateurs(page) {
  await page.goto(`${BASE}/admin/users`, { waitUntil: 'domcontentloaded' })
  await page.locator('tr.user-row, .empty-state').first().waitFor({ timeout: ATTENTE }).catch(() => {})
  return {
    entete: (await page.locator('table th').allTextContents()).some((t) => t.trim() === ETIQUETTE_COURRIEL),
    recherche: await page.locator('input[placeholder^="Rechercher"]').first().getAttribute('placeholder').catch(() => ''),
  }
}

/** ENS03 → ENS06 : les trois associations, dites puis validées ; rend le texte du bouton et l'aperçu (sans « remplace »). */
async function affecterLesTrois(fenetre) {
  await fenetre.locator('[data-champ="matiere-a-ajouter"]').waitFor({ timeout: ATTENTE })
  for (const [matiere, classes] of [[web, [a, b]], [bdd, [b]]]) {
    await fenetre.locator('[data-champ="matiere-a-ajouter"]').selectOption({ label: matiere.libelle })
    await fenetre.getByRole('button', { name: 'Ajouter cette matière', exact: true }).click()
    for (const c of classes) await ligneDeMatiere(fenetre, matiere.libelle).getByLabel(c.libelle, { exact: true }).check()
  }
  const lignes = await fenetre.locator('[data-test="apercu"] li').allInnerTexts()
  return {
    bouton: (await fenetre.locator('[data-test="valider-affectations"]').innerText()).trim(),
    apercu: lignes.map((t) => t.replace(/^Ajoutée : /, '').replace(/ \(remplace .*\)$/, '').trim()).sort().join(' | '),
    remplace: lignes.join(' '),
  }
}

async function activer(navigateur, lien) {
  const chemin = cheminDuLien(lien)
  if (!chemin) return null
  const contexte = await navigateur.newContext()
  try {
    const page = await contexte.newPage()
    await page.goto(`${BASE}${chemin}`, { waitUntil: 'domcontentloaded' })
    await page.locator('#password').waitFor({ state: 'visible', timeout: ATTENTE })
    await page.fill('#password', MOT_DE_PASSE)
    await page.fill('#password_confirmation', MOT_DE_PASSE)
    const reponse = appel(page, 'POST', '/activation')
    await bouton(page, 'Enregistrer').click()
    return (await reponse).status()
  } finally {
    await contexte.close()
  }
}

async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const lectures = {}
  const fin = (echec) => ({ echec, lectures })
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, MOT_DE_PASSE)
    if (!connecte) return fin(`connexion refusée : ${alerte}`)
    lectures.utilisateurs = await lireLesUtilisateurs(page)
    await allerALaListe(page)
    lectures.liste = await lireLaListe(page)
    await capturer(page, 'liste', taille)
    if (!lectures.liste.ajouter) return fin('aucun bouton « Ajouter un enseignant » sur la page des enseignants')

    await page.getByRole('button', { name: AJOUTER, exact: true }).first().click()
    const ajout = page.getByRole('dialog', { name: AJOUTER, exact: true })
    await ajout.locator('form.compte-creation').waitFor({ timeout: ATTENTE })
    lectures.fenetre = {
      titre: (await ajout.count()) === 1 ? AJOUTER : null,
      role: await ajout.locator('[data-champ="role"]').inputValue(),
      courriel: (await ajout.getByLabel(ETIQUETTE_COURRIEL, { exact: true }).count()) === 1,
      phrase: await ajout.locator('[data-test="creation-aide"]').innerText().catch(() => ''),
      bouton: await ajout.getByRole('button', { name: BOUTON_CREER, exact: true }).isVisible(),
      annuler: await ajout.getByRole('button', { name: 'Annuler', exact: true }).isVisible(),
    }
    await capturer(page, 'ajout', taille)

    const jeton = `${taille.nom}${Date.now().toString(36)}`
    const nom = `Aminata E2E 869 ${jeton}`
    const courriel = `aminata869-${jeton}@exemple.test`
    await ajout.locator('[data-champ="nom"]').fill(nom)
    await ajout.locator('[data-champ="courriel"]').fill(courriel)
    const creation = appel(page, 'POST', '/users')
    await ajout.locator('form.compte-creation button[type="submit"]').click()
    const statut = (await creation.catch(() => null))?.status() ?? null
    await ajout.locator('[data-test="suite-enseignant"]').waitFor({ timeout: ATTENTE }).catch(() => {})
    lectures.cree = {
      statut,
      invitation: await ajout.locator('[data-test="etat-invitation"]').innerText().catch(() => ''),
      affectations: await ajout.locator('[data-test="etat-affectations"]').innerText().catch(() => ''),
      choix: (await ajout.getByRole('button', { name: AFFECTER_MAINTENANT, exact: true }).isVisible().catch(() => false))
        && (await ajout.getByRole('button', { name: PLUS_TARD, exact: true }).isVisible().catch(() => false)),
    }
    // Le lien sert à l'activation : il n'est jamais écrit dans un rapport (il ouvre le compte).
    const lien = await ajout.locator('[data-champ="lien-secours"]').inputValue().catch(() => '')
    await capturer(page, 'cree', taille)
    if (!lectures.cree.choix) return fin('aucune suite « Affecter des matières et des classes » après la création')

    await ajout.getByRole('button', { name: AFFECTER_MAINTENANT, exact: true }).click()
    const fenetre = page.getByRole('dialog', { name: `${GERER} de ${nom}`, exact: true })
    await fenetre.waitFor({ timeout: ATTENTE })
    lectures.affectations = { titre: true, ...(await affecterLesTrois(fenetre)) }
    await capturer(page, 'affectations', taille)
    await fenetre.locator('[data-test="valider-affectations"]').click()
    await fenetre.locator('[role="status"]', { hasText: 'Affectations enregistrées' }).waitFor({ timeout: ATTENTE }).catch(() => {})
    lectures.enregistre = { annonce: await fenetre.locator('[role="status"]').innerText().catch(() => '') }
    lectures.enregistre.api = await couplesServeur(page, courriel)
    await fenetre.locator('[data-test="fermer-affectations"]').click()

    await allerALaListe(page)
    lectures.enregistre.resume = await carte(page, courriel).locator('[data-test="resume-affectations"]').innerText().catch(() => '')
    lectures.activation = { avant: await carte(page, courriel).locator('[data-test="statut-compte"]').innerText().catch(() => '') }
    const compteurAvant = await valeurDuCompteur(page, 'comptes-actives')
    await carte(page, courriel).scrollIntoViewIfNeeded().catch(() => {})
    await capturer(page, 'apres', taille)

    await carte(page, courriel).getByRole('button', { name: GERER, exact: true }).click()
    await fenetre.locator('input[type="checkbox"]').first().waitFor({ timeout: ATTENTE })
    lectures.revalidation = {
      inactif: await fenetre.locator('[data-test="valider-affectations"]').getAttribute('aria-disabled'),
      api: await couplesServeur(page, courriel),
    }
    await ligneDeMatiere(fenetre, web.libelle).getByLabel(b.libelle, { exact: true }).uncheck()
    lectures.retrait = { bouton: (await fenetre.locator('[data-test="valider-affectations"]').innerText()).trim() }
    const retrait = appel(page, 'PATCH', /\/api\/classes\/\d+\/matieres\/\d+$/)
    await fenetre.locator('[data-test="valider-affectations"]').click()
    await retrait.catch(() => null)
    await fenetre.locator('[role="status"]', { hasText: 'Affectations enregistrées' }).waitFor({ timeout: ATTENTE }).catch(() => {})
    lectures.retrait.api = await couplesServeur(page, courriel)
    await fenetre.locator('[data-test="fermer-affectations"]').click()

    const activation = await activer(navigateur, lien)
    if (activation !== 200) return fin(`activation par le lien de secours : HTTP ${activation ?? 'aucun lien'}, 200 attendu`)
    await allerALaListe(page)
    lectures.activation.apres = await carte(page, courriel).locator('[data-test="statut-compte"]').innerText().catch(() => '')
    lectures.activation.ecart = (await valeurDuCompteur(page, 'comptes-actives')) - compteurAvant
    await carte(page, courriel).scrollIntoViewIfNeeded().catch(() => {})
    await capturer(page, 'active', taille)
    return fin(null)
  } catch (erreur) {
    // Un échec du parcours se VOIT : l'écran au moment de l'erreur, sous un nom fixe.
    await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
    throw erreur
  } finally {
    await contexte.close()
  }
}

/** L'erreur et son journal Playwright : la première ligne seule ne dit ni quel élément ni pourquoi. */
const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    // Au téléphone, les couples ont déjà un titulaire (l'enseignant du grand écran) : l'aperçu doit le nommer.
    const constats = [...constatsAffectations(attendus), ...(taille.nom === 'telephone'
      ? [{ libelle: 'un titulaire remplacé est nommé avant validation', ou: 'affectations.remplace', contient: '(remplace ' }]
      : [])]
    try {
      const { echec, lectures } = await parcourir(navigateur, taille)
      resultats.push({ taille: taille.nom, echec, constats: constater(constats, lectures) })
    } catch (erreur) {
      resultats.push({ taille: taille.nom, echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] })
    }
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'affectations-enseignant.json'), JSON.stringify({ resultats, annonceAttendue: ANNONCE_TROIS }, null, 2))
const { markdown, vert } = resumeAffectations(resultats)
writeFileSync(join(sortie, 'affectations-enseignant.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

// #867-a (recette du 22/12 : UX01, CL01, CL12, CL05) — créer une classe sans quitter la liste, au rendu. L'admin de
// l'école LMS (autonome), à 1920 puis à 390 ; le détail des constats est dans e2e/fenetre-classes.mjs.
// Les états « école sans classe » et « erreur de chargement » ne peuvent pas naître du jeu (il a des classes, le serveur
// répond) : la SEULE lecture de la liste des classes locales y est simulée (page.route), rien d'autre. « Aucun résultat »
// est réel (filtre « Archivées »), et « Réessayer » relit la VRAIE liste.
// Captures clair/sombre, mêmes noms avant/après : `captures/fenetre-classes/<étape>_<taille>_<thème>.png`.
//
// Avant #867-a, il n'y a ni bouton ni fenêtre : le parcours le CONSTATE (rouge) et capture la page telle quelle.
//
// Usage : node e2e/parcours-fenetre-classes.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { constater } from './page-utilisateurs.mjs'
import { TAILLES_867, constatsFenetre, groupesDansLOrdre, resumeFenetre } from './fenetre-classes.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-fenetre-classes.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'fenetre-classes')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const CODE_PRIS = 'E2E-6A' // le code de la 6e A du jeu (e2e/ecole-lms.ps1) : le serveur le refuse (422)

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturer(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

const bouton = (page, nom) => page.getByRole('button', { name: nom, exact: true }).first()
const dialogue = (page) => page.getByRole('dialog', { name: 'Nouvelle classe' })
const visible = (loc, timeout = 5000) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false)
const cache = (loc, timeout = 5000) => loc.waitFor({ state: 'hidden', timeout }).then(() => true, () => false)
const aLeFocus = (loc) => loc.evaluate((el) => document.activeElement === el).catch(() => false)
const contientLeFocus = (loc) => loc.evaluate((el) => el.contains(document.activeElement)).catch(() => false)

/** « Classes » : le bouton, la fenêtre, Échap, un refus, un double clic, le succès. */
async function fenetreSurLaListe(page, taille, lectures) {
  await page.goto(`${BASE}/admin/classes`, { waitUntil: 'domcontentloaded' })
  await page.locator('.class-card, .empty-state, .error-state').first().waitFor({ timeout: ATTENTE }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  const nouvelle = bouton(page, 'Nouvelle classe')
  const [boiteBouton, boiteCarte] = await Promise.all([
    nouvelle.boundingBox().catch(() => null), page.locator('.class-card').first().boundingBox().catch(() => null),
  ])
  lectures.liste = { boutonAuDessus: Boolean(boiteBouton && boiteCarte) && boiteBouton.y + boiteBouton.height <= boiteCarte.y + 0.5 }
  await capturer(page, 'classes-liste', taille)
  if (!boiteBouton) return

  await nouvelle.click()
  const fenetre = dialogue(page)
  lectures.fenetre = {
    dialogueNomme: await visible(fenetre),
    focusDedans: await contientLeFocus(fenetre),
    listeDerriere: await page.locator('.classes-grid .class-card').first().isVisible().catch(() => false),
  }
  await capturer(page, 'fenetre-ouverte', taille)

  await page.keyboard.press('Escape')
  lectures.echap = { ferme: await cache(fenetre), focusRendu: await aLeFocus(nouvelle) }

  await nouvelle.click()
  await visible(fenetre)
  const libelleRefuse = `Refus 867 ${taille.nom}`
  await fenetre.locator('[data-champ="libelle"]').fill(libelleRefuse)
  await fenetre.locator('[data-champ="code"]').fill(CODE_PRIS)
  // #868-a (recette CL09) : la capacité est un choix obligatoire ; sans lui, aucun POST ne partirait.
  await fenetre.locator('input[type="radio"][value="sans_limite"]').check()
  const refus = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/classes'), { timeout: ATTENTE }).catch(() => null)
  await fenetre.getByRole('button', { name: 'Créer la classe' }).click()
  await refus
  await page.waitForTimeout(500)
  const erreurDuCode = await fenetre.locator('[data-champ="code"]').evaluate((c) => (c.getAttribute('aria-describedby') ?? '').split(' ')
    .map((id) => document.getElementById(id)).filter((el) => el && el.id.endsWith('-erreur')).map((el) => el.textContent.trim()).join('')).catch(() => '')
  lectures.refus = {
    fenetreOuverte: await fenetre.isVisible().catch(() => false),
    saisieGardee: (await fenetre.locator('[data-champ="libelle"]').inputValue().catch(() => '')) === libelleRefuse,
    messageSousLeCode: erreurDuCode.length > 0,
  }
  await capturer(page, 'refus-garde-la-saisie', taille)

  // Un libellé neuf à chaque taille ; le code est vidé (facultatif). Un double clic : un seul POST attendu.
  const libelle = `Fenetre 867 ${taille.nom} ${Date.now() % 100000}`
  await fenetre.locator('[data-champ="libelle"]').fill(libelle)
  await fenetre.locator('[data-champ="code"]').fill('')
  let posts = 0
  const compter = (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/classes')) posts += 1 }
  page.on('request', compter)
  await fenetre.getByRole('button', { name: 'Créer la classe' }).dblclick()
  const fermee = await cache(fenetre, ATTENTE)
  await page.waitForTimeout(1500)
  page.off('request', compter)
  const annonce = page.locator('.classe-creee')
  lectures.envoi = {
    posts,
    fermee,
    annonce: (await annonce.textContent({ timeout: 3000 }).catch(() => '') ?? '').includes(`Classe « ${libelle} » créée.`),
    voirLaClasse: await annonce.getByRole('link', { name: 'Voir la classe' }).isVisible().catch(() => false),
    dansLaListe: await visible(page.locator('.class-card', { hasText: libelle }).first(), ATTENTE),
  }
  await capturer(page, 'classe-creee', taille)
}

/** La SEULE lecture de la liste des classes locales (GET …/classes, hors du proxy KLASSCI). */
const estLaListeLocale = (requete) => requete.method() === 'GET' && /\/classes$/.test(new URL(requete.url()).pathname)
  && !new URL(requete.url()).pathname.includes('/proxy/')

async function simuler(page, reponse) {
  await page.route((url) => /\/classes$/.test(url.pathname) && !url.pathname.includes('/proxy/'), (route) => (
    estLaListeLocale(route.request()) ? route.fulfill(reponse) : route.continue()
  ))
}

async function ouvrirLesCodes(page) {
  await page.goto(`${BASE}/admin/enrolment-codes`, { waitUntil: 'domcontentloaded' })
  await page.locator('.code-card, .empty-state, [role="alert"].banner').first().waitFor({ timeout: ATTENTE }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
}

/** « Classes et codes d'inscription » : l'ordre de l'écran et ses trois états. */
async function codesEtEtats(page, taille, lectures) {
  await ouvrirLesCodes(page)
  const boite = (loc) => loc.boundingBox().catch(() => null)
  const [titre, nombre, nouvelle, filtres, carte] = await Promise.all([
    boite(page.locator('h1').first()), boite(page.locator('.nombre-de-classes').first()), boite(bouton(page, 'Nouvelle classe')),
    boite(page.locator('.filtres').first()), boite(page.locator('.code-card').first()),
  ])
  const formulairesVisibles = await page.locator('form:visible').count()
  lectures.codes = { ordre: groupesDansLOrdre([[titre, nombre, nouvelle], [filtres], [carte]]), aucunFormulaire: formulairesVisibles === 0 }
  await capturer(page, 'codes-liste', taille)

  const vide = page.locator('.empty-state').first()
  await page.locator('select[data-champ="statut"]').selectOption('archivee').catch(() => {})
  const texteVide = (await visible(vide, ATTENTE)) ? await vide.textContent() : ''
  lectures.etats = { aucunResultat: texteVide.includes('Aucun résultat') && !texteVide.includes('Aucune classe pour le moment') }
  await capturer(page, 'etat-aucun-resultat', taille)
  await bouton(page, 'Effacer les filtres').click({ timeout: 3000 }).catch(() => {})
  lectures.etats.effacer = await visible(page.locator('.code-card').first(), ATTENTE)

  const SANS_CLASSE = { status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } }) }
  await simuler(page, SANS_CLASSE)
  await ouvrirLesCodes(page)
  const texteSans = (await visible(vide, ATTENTE)) ? await vide.textContent() : ''
  lectures.etats.sansClasse = texteSans.includes('Aucune classe pour le moment')
  await capturer(page, 'etat-sans-classe', taille)
  await bouton(page, 'Créer ma première classe').click({ timeout: 3000 }).catch(() => {})
  lectures.etats.creerPremiere = await visible(dialogue(page))
  await page.keyboard.press('Escape')
  await page.unrouteAll({ behavior: 'wait' })

  await simuler(page, { status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Service indisponible.' }) })
  await ouvrirLesCodes(page)
  const reessayer = bouton(page, 'Réessayer')
  lectures.etats.erreur = (await visible(reessayer, 30000)) && !(await vide.isVisible().catch(() => false))
  await capturer(page, 'etat-erreur', taille)
  await page.unrouteAll({ behavior: 'wait' })
  await reessayer.click({ timeout: 3000 }).catch(() => {})
  lectures.etats.reessayerRelit = await visible(page.locator('.code-card').first(), ATTENTE)
}

async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const lectures = {}
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return { echec: `connexion refusée : ${alerte}`, constats: constater(constatsFenetre(), lectures) }
    await fenetreSurLaListe(page, taille, lectures)
    await codesEtEtats(page, taille, lectures)
    return { echec: null, constats: constater(constatsFenetre(), lectures) }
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
  for (const taille of TAILLES_867) {
    let resultat
    try {
      resultat = { taille: taille.nom, ...(await parcourir(navigateur, taille)) }
    } catch (erreur) {
      resultat = { taille: taille.nom, echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] }
    }
    resultats.push(resultat)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'fenetre-classes.json'), JSON.stringify(resultats, null, 2))
const { markdown, vert } = resumeFenetre(resultats)
writeFileSync(join(sortie, 'fenetre-classes.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

// #867-b (recette du 22/12 : UX01, CL05 appliqué à Sessions ; décision du user du 23/12) — créer une session, ou une
// formation, sans quitter la liste des sessions, au rendu. L'admin de l'école LMS, à 1920 puis à 390 ; le détail des
// constats est dans e2e/fenetre-sessions.mjs.
// Ne peuvent pas naître du jeu sans casser les autres pas : un refus du serveur à la création (le POST est SIMULÉ en
// 422, une fois), une école sans session, des archivées seulement, une panne (la SEULE lecture de la liste des sessions
// est simulée, rien d'autre). Les créations réussies sont réelles, et « Réessayer » relit la VRAIE liste.
// Captures clair/sombre, mêmes noms avant/après : `captures/fenetre-sessions/<étape>_<taille>_<thème>.png`.
//
// Avant #867-b, il n'y a ni bouton ni fenêtre : le parcours le CONSTATE (rouge) et capture la page telle quelle.
//
// Usage : node e2e/parcours-fenetre-sessions.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { constater } from './page-utilisateurs.mjs'
import { TAILLES_867, constatsFenetreSessions, resumeFenetreSessions } from './fenetre-sessions.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-fenetre-sessions.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'fenetre-sessions')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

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

const bouton = (racine, nom) => racine.getByRole('button', { name: nom, exact: true }).first()
const dialogue = (page, nom) => page.getByRole('dialog', { name: nom })
const visible = (loc, timeout = 5000) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false)
const cache = (loc, timeout = 5000) => loc.waitFor({ state: 'hidden', timeout }).then(() => true, () => false)
const present = async (loc) => (await loc.count().catch(() => 0)) > 0
const aLeFocus = (loc) => loc.evaluate((el) => document.activeElement === el).catch(() => false)
const contientLeFocus = (loc) => loc.evaluate((el) => el.contains(document.activeElement)).catch(() => false)
const texte = async (loc) => (await loc.first().textContent({ timeout: 3000 }).catch(() => '')) ?? ''
const carte = (page) => page.locator('article.period-card').first()

/**
 * L'API des sessions (…/api/training-sessions), JAMAIS la page /admin/training-sessions, dont le chemin finit pareil :
 * la lecture de la liste (GET, avec ou sans `archivees`) et le POST de création.
 */
const API_SESSIONS = /\/api\/(?:v1\/)?training-sessions$/
const estLApi = (url) => API_SESSIONS.test(url.pathname)
const estLaListe = (requete) => requete.method() === 'GET' && estLApi(new URL(requete.url()))
const estLaCreation = (requete) => requete.method() === 'POST' && estLApi(new URL(requete.url()))
const avecArchivees = (requete) => new URL(requete.url()).searchParams.get('archivees') === '1'

async function ouvrirLesSessions(page) {
  await page.goto(`${BASE}/admin/training-sessions`, { waitUntil: 'domcontentloaded' })
  await page.locator('article.period-card, .empty-state, [role="alert"]').first().waitFor({ timeout: ATTENTE }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
}

/** L'en-tête : les deux boutons au-dessus de la liste, aucun formulaire ouvert. */
async function enTete(page, taille, lectures) {
  await ouvrirLesSessions(page)
  const boite = (loc) => loc.boundingBox().catch(() => null)
  const [session, formation, liste] = await Promise.all([
    boite(bouton(page, 'Nouvelle session')), boite(bouton(page, 'Nouvelle formation')),
    boite(page.locator('article.period-card, .empty-state').first()),
  ])
  lectures.liste = {
    boutonsAuDessus: Boolean(session && formation && liste) && [session, formation].every((b) => b.y + b.height <= liste.y + 0.5),
    aucunFormulaire: (await page.locator('form:visible').count()) === 0,
  }
  await capturer(page, 'sessions-liste', taille)
}

/** « Nouvelle formation » : la fenêtre, le succès, la liste des formations, puis la session suivante proposée. */
async function formationEnFenetre(page, taille, lectures, titre) {
  if (!(await present(bouton(page, 'Nouvelle formation')))) return false
  await bouton(page, 'Nouvelle formation').click()
  const fenetre = dialogue(page, 'Nouvelle formation')
  lectures.formation = { dialogueNomme: await visible(fenetre) }
  await fenetre.locator('#titre').fill(titre)
  await capturer(page, 'formation-ouverte', taille)
  const reponse = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/programs'), { timeout: ATTENTE }).catch(() => null)
  await bouton(fenetre, 'Créer la formation').click()
  await reponse
  lectures.formation.fermee = await cache(fenetre, ATTENTE)
  const annonce = await texte(page.locator('.creation-annoncee'))
  lectures.formation.annonce = annonce.includes(`Formation « ${titre} » créée.`) && annonce.includes('Étape suivante')
  lectures.formation.dansLaListe = await visible(page.locator('li.formation', { hasText: titre }).first(), ATTENTE)
  await capturer(page, 'formation-creee', taille)
  await bouton(page, 'Créer une session pour cette formation').click({ timeout: 3000 }).catch(() => {})
  const choisie = await dialogue(page, 'Nouvelle session').locator('select#program_id option:checked').innerText({ timeout: 5000 }).catch(() => '')
  lectures.formation.sessionPreselectionnee = choisie.includes(titre)
  return true
}

/** Dans la fenêtre « Nouvelle session » ouverte : un refus simulé garde la saisie ; un double clic, un seul POST. */
async function sessionEnFenetre(page, taille, lectures, libelle) {
  const fenetre = dialogue(page, 'Nouvelle session')
  if (!(await visible(fenetre))) return
  await capturer(page, 'session-ouverte', taille)
  const refuse = `Refus 867 ${taille.nom}`
  await fenetre.locator('#libelle').fill(refuse)
  await page.route(estLApi, (route) => (estLaCreation(route.request())
    ? route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Données invalides.', errors: { libelle: ['Refus simulé (E2E #867-b).'] } }) })
    : route.continue()), { times: 1 })
  await bouton(fenetre, 'Créer la période').click()
  await page.waitForTimeout(800)
  lectures.refus = {
    fenetreOuverte: await fenetre.isVisible().catch(() => false),
    saisieGardee: (await fenetre.locator('#libelle').inputValue().catch(() => '')) === refuse,
    messageSousLeLibelle: (await texte(fenetre.locator('#libelle-erreur'))).includes('Refus simulé'),
  }
  await capturer(page, 'refus-garde-la-saisie', taille)
  await page.unrouteAll({ behavior: 'wait' })

  await fenetre.locator('#libelle').fill(libelle)
  let posts = 0
  const compter = (r) => { if (estLaCreation(r)) posts += 1 }
  page.on('request', compter)
  await bouton(fenetre, 'Créer la période').dblclick()
  const fermee = await cache(fenetre, ATTENTE)
  await page.waitForTimeout(1500)
  page.off('request', compter)
  const annonce = page.locator('.creation-annoncee')
  const lu = await texte(annonce)
  lectures.envoi = {
    posts,
    fermee,
    annonce: lu.includes(`Session « ${libelle} » créée`) && lu.includes('Étape suivante'),
    voirLaSession: await bouton(annonce, 'Voir la session').isVisible().catch(() => false),
    enTete: (await texte(carte(page).getByRole('heading'))).trim() === libelle,
  }
  await capturer(page, 'session-creee', taille)
}

/** « Nouvelle session » de l'en-tête : le dialogue, le focus, la liste derrière ; Échap rend le focus. */
async function fenetreEtEchap(page, lectures) {
  const nouvelle = bouton(page, 'Nouvelle session')
  if (!(await present(nouvelle))) return
  await nouvelle.click()
  const fenetre = dialogue(page, 'Nouvelle session')
  lectures.fenetre = {
    dialogueNomme: await visible(fenetre),
    focusDedans: await contientLeFocus(fenetre),
    listeDerriere: await carte(page).isVisible().catch(() => false),
  }
  await page.keyboard.press('Escape')
  lectures.echap = { ferme: await cache(fenetre), focusRendu: await aLeFocus(nouvelle) }
}

const VIDE = { status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [], meta: { current_page: 1, last_page: 1, total: 0 } }) }
const ARCHIVEE = { id: 986701, libelle: 'Archivée simulée (E2E #867-b)', status: 'archivee', phase: 'terminee', en_cours: false, program_id: null }
const UNE_ARCHIVEE = { ...VIDE, body: JSON.stringify({ success: true, data: [ARCHIVEE], meta: { current_page: 1, last_page: 1, total: 1 } }) }

/** Simule la SEULE lecture de la liste des sessions : `sans` pour la liste, `avec` pour la lecture avec les archivées. */
async function simuler(page, sans, avec = sans) {
  await page.route(estLApi, (route) => (
    estLaListe(route.request()) ? route.fulfill(avecArchivees(route.request()) ? avec : sans) : route.continue()
  ))
}

/** Les trois états de la liste : aucune session, des archivées seulement, une panne. */
async function etats(page, taille, lectures) {
  const vide = page.locator('.empty-state').first()
  await simuler(page, VIDE)
  await ouvrirLesSessions(page)
  const texteSans = (await visible(vide, ATTENTE)) ? await texte(vide) : ''
  lectures.etats = { sansSession: texteSans.includes('Aucune session pour le moment') }
  await capturer(page, 'etat-sans-session', taille)
  await bouton(page, 'Créer ma première session').click({ timeout: 3000 }).catch(() => {})
  lectures.etats.creerPremiere = await visible(dialogue(page, 'Nouvelle session'))
  await page.keyboard.press('Escape')
  await page.unrouteAll({ behavior: 'wait' })

  await simuler(page, VIDE, UNE_ARCHIVEE)
  await ouvrirLesSessions(page)
  await page.waitForTimeout(500)
  // Le message de #611, où qu'il soit (l'écran d'avant le pose en <p> ; la case « Voir les … archivées » n'est PAS lui).
  const masquees = page.locator('.empty-state, .admin-institutions-container > p').filter({ hasText: /archivées sont masquées/ })
  lectures.etats.archiveesMasquees = (await visible(masquees.first(), ATTENTE)) && !(await texte(vide)).includes('Aucune session pour le moment')
  await capturer(page, 'etat-archivees-masquees', taille)
  await page.unrouteAll({ behavior: 'wait' })

  await simuler(page, { status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Service indisponible.' }) })
  await ouvrirLesSessions(page)
  const reessayer = bouton(page, 'Réessayer')
  lectures.etats.erreur = (await visible(reessayer, 30000)) && !(await vide.isVisible().catch(() => false))
  await capturer(page, 'etat-erreur', taille)
  await page.unrouteAll({ behavior: 'wait' })
  await reessayer.click({ timeout: 3000 }).catch(() => {})
  lectures.etats.reessayerRelit = await visible(carte(page), ATTENTE)
}

async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const lectures = {}
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return { echec: `connexion refusée : ${alerte}`, constats: constater(constatsFenetreSessions(), lectures) }
    const suffixe = `${taille.nom} ${Date.now() % 100000}`
    await enTete(page, taille, lectures)
    if (await formationEnFenetre(page, taille, lectures, `Formation 867 ${suffixe}`)) {
      await sessionEnFenetre(page, taille, lectures, `Session 867 ${suffixe}`)
    }
    await fenetreEtEchap(page, lectures)
    await etats(page, taille, lectures)
    return { echec: null, constats: constater(constatsFenetreSessions(), lectures) }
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

writeFileSync(join(sortie, 'fenetre-sessions.json'), JSON.stringify(resultats, null, 2))
const { markdown, vert } = resumeFenetreSessions(resultats)
writeFileSync(join(sortie, 'fenetre-sessions.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

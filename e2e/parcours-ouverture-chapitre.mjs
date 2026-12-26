// #913 (D1) — l'ouverture d'un chapitre ne se perd jamais, et son temps survit à l'onglet fermé. Sur le jeu de
// e2e/ecole-lms.ps1 (école AUTONOME : l'enseignant 1 enseigne les Mathématiques en « 6e A E2E », la classe de
// l'apprenant 1), au grand écran :
// 1. l'enseignant 1 crée, par l'API, deux leçons publiées NEUVES (aucune progression lue avant) : la première à deux
//    chapitres (A puis B), la seconde à un chapitre (C) ;
// 2. l'apprenant 1 ouvre la première : A s'affiche, il passe à B après 1 s ; les écritures `POST /chapters/{id}/time`
//    émises par sa page sont lues (corps et réponse du serveur) ;
// 3. il lit B 8 s, puis la page est MASQUÉE (`visibilitychange`, `document.visibilityState` forcé à « hidden » : un
//    navigateur sans tête ne masque jamais une page), puis un `pagehide` est émis : une seule écriture attendue ;
//    le temps de B est relu sur le serveur ;
// 4. il ouvre la seconde leçon dans un NOUVEL ONGLET (`window.open`, qui copie la session), lit C 8 s, et l'onglet
//    est FERMÉ (`page.close`, `pagehide` réel) sans masquage préalable : le temps de C est relu sur le serveur.
// Une seule taille : le défaut ne tient pas à la mise en page. Captures `captures/ouverture-chapitre/<étape>_grand.png`.
//
// Entrées : le jeu de e2e/ecole-lms.ps1, le dossier de sortie.
// Sorties : ouverture-chapitre.json, ouverture-chapitre.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-ouverture-chapitre.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { lireApi } from './fonctionnels.mjs'
import { TAILLES } from './formulaires.mjs'
import { LECTURE_SECONDES, constater, resumeOuvertureChapitre, tempsRelu } from './ouverture-chapitre.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-ouverture-chapitre.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'ouverture-chapitre')
mkdirSync(dossier, { recursive: true })
const GRAND = TAILLES.find((t) => t.nom === 'grand')
const ATTENTE = 15000
const CAPTURE = Object.freeze({ fullPage: true, animations: 'disabled' })
const TITRES = Object.freeze({
  lecon: 'Lecon D1, lecture des chapitres',
  a: 'Chapitre D1-A, la lecture breve',
  b: 'Chapitre D1-B, la page masquee',
  leconOnglet: 'Lecon D1, onglet ferme',
  c: 'Chapitre D1-C, l onglet ferme',
})

const pause = (ms) => new Promise((fin) => setTimeout(fin, ms))
const visible = (loc, timeout = ATTENTE) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false)
const capturer = (page, etape) => page.screenshot({ path: join(dossier, `${etape}_${GRAND.nom}.png`), ...CAPTURE })
const boutonDuChapitre = (page, titre) => page.getByRole('button', { name: titre })

/** `POST /api{chemin}` avec le jeton de la session de la page. */
function ecrireApi(page, chemin, corps) {
  return page.evaluate(async ({ url, corps }) => {
    const jeton = sessionStorage.getItem('token')
    const r = await fetch(url, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` },
      body: JSON.stringify(corps),
    })
    let donnees = null
    try { donnees = await r.json() } catch { /* corps non JSON : seul le statut compte */ }
    return { statut: r.status, corps: donnees }
  }, { url: `/api${chemin}`, corps })
}

/** Une leçon publiée de la classe et de la matière du jeu, et ses chapitres dans l'ordre. Rend les ids. */
async function creerLecon(enseignant, titre, chapitres) {
  const lecon = await ecrireApi(enseignant, '/lessons', {
    title: titre, type: 'cours', classe_id: jeu.classes[0], matiere_id: jeu.matieres[0],
    content: 'Contenu fictif.', status: 'published',
  })
  if (lecon.statut !== 201) throw new Error(`leçon « ${titre} » refusée (HTTP ${lecon.statut})`)
  const ids = []
  for (const [ordre, titreChapitre] of chapitres.entries()) {
    const chapitre = await ecrireApi(enseignant, `/lessons/${lecon.corps.data.id}/chapters`, {
      titre: titreChapitre, description: 'Chapitre fictif du parcours D1.', ordre,
    })
    if (chapitre.statut !== 201) throw new Error(`chapitre « ${titreChapitre} » refusé (HTTP ${chapitre.statut})`)
    ids.push(chapitre.corps.data.id)
  }
  return { lecon: lecon.corps.data.id, chapitres: ids }
}

/** Le journal des écritures du temps émises par la page : chapitre, secondes envoyées, statut rendu par le serveur. */
function espionner(page) {
  const journal = []
  page.on('request', (requete) => {
    if (requete.method() !== 'POST') return
    const m = /\/chapters\/(\d+)\/time$/.exec(new URL(requete.url()).pathname)
    if (!m) return
    let secondes
    try { secondes = requete.postDataJSON()?.time_spent_seconds } catch { secondes = undefined }
    const entree = { chapitre: Number(m[1]), secondes, statut: null }
    entree.fin = Promise.race([requete.response(), pause(10000).then(() => null)])
      .then((r) => { entree.statut = r ? r.status() : null }, () => {})
    journal.push(entree)
  })
  return journal
}

/** Les écritures d'un chapitre (toutes si `chapitre` est nul) entre deux positions du journal, réponses attendues. */
async function ecritures(journal, chapitre, depuis = 0, jusqua = journal.length) {
  const tranche = journal.slice(depuis, jusqua)
  await Promise.all(tranche.map((e) => e.fin))
  return tranche.filter((e) => chapitre === null || e.chapitre === chapitre).map(({ secondes, statut }) => ({ secondes, statut }))
}

async function attendreQue(condition, ms = 5000) {
  const fin = Date.now() + ms
  while (Date.now() < fin) {
    if (condition()) return true
    await pause(100)
  }
  return condition()
}

/** Le temps du chapitre relu sur le serveur, par l'apprenant ; relu jusqu'à `ms` tant qu'il n'est pas juste. */
async function relireLeTemps(page, chapitre, ms = 0) {
  const fin = Date.now() + ms
  let lu
  do {
    const r = await lireApi(page, `/chapters/${chapitre}/progress`)
    lu = { statut: r.statut, secondes: r.corps?.data?.time_spent_seconds }
    if (tempsRelu(lu)) return lu
    await pause(500)
  } while (Date.now() < fin)
  return lu
}

async function parcourir(enseignant, apprenant, lectures) {
  const lecon = await creerLecon(enseignant, TITRES.lecon, [TITRES.a, TITRES.b])
  const leconOnglet = await creerLecon(enseignant, TITRES.leconOnglet, [TITRES.c])
  const [a, b] = lecon.chapitres
  const [c] = leconOnglet.chapitres

  // 2. A affiché, B après 1 s.
  const journal = espionner(apprenant)
  await apprenant.goto(`${BASE}/student/lessons/${lecon.lecon}`, { waitUntil: 'domcontentloaded' })
  if (!(await visible(boutonDuChapitre(apprenant, TITRES.a)))) return 'le chapitre A n’est pas affiché à l’apprenant'
  await attendreQue(() => journal.some((e) => e.chapitre === a))
  await pause(1000)
  const avantB = journal.length
  await boutonDuChapitre(apprenant, TITRES.b).click()
  await attendreQue(() => journal.slice(avantB).some((e) => e.chapitre === b))
  await pause(500)
  lectures.ouvertureSuivante = await ecritures(journal, b, avantB)
  await capturer(apprenant, 'chapitre-suivant')

  // 3. B lu 8 s, page masquée, puis pagehide.
  await pause(LECTURE_SECONDES * 1000)
  const avantMasquage = journal.length
  await apprenant.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await attendreQue(() => journal.length > avantMasquage, 3000)
  await pause(1000)
  const avantPagehide = journal.length
  await apprenant.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })))
  await pause(2000)
  lectures.masquage = {
    auMasquage: await ecritures(journal, b, avantMasquage, avantPagehide),
    auPagehide: await ecritures(journal, null, avantPagehide),
  }
  lectures.ouvertureBreve = await ecritures(journal, a)
  await capturer(apprenant, 'page-masquee')
  lectures.tempsMasquage = { ...(await relireLeTemps(apprenant, b)), ecrit: lectures.masquage.auMasquage[0]?.secondes ?? null }

  // 4. C lu 8 s dans un nouvel onglet, fermé sans masquage.
  const [onglet] = await Promise.all([
    apprenant.context().waitForEvent('page', { timeout: ATTENTE }),
    apprenant.evaluate((url) => { window.open(url, '_blank') }, `${BASE}/student/lessons/${leconOnglet.lecon}`),
  ])
  onglet.on('dialog', (d) => d.accept().catch(() => {}))
  await onglet.setViewportSize({ width: GRAND.width, height: GRAND.height })
  if (!(await visible(boutonDuChapitre(onglet, TITRES.c)))) {
    await capturer(onglet, 'onglet-avant-fermeture')
    return 'le chapitre C n’est pas affiché dans le nouvel onglet'
  }
  await pause(LECTURE_SECONDES * 1000)
  await capturer(onglet, 'onglet-avant-fermeture')
  await onglet.close({ runBeforeUnload: true })
  lectures.tempsFermeture = await relireLeTemps(apprenant, c, 10000)
  return null
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  const enseignant = await (await navigateur.newContext()).newPage()
  const apprenant = await (await navigateur.newContext({ viewport: { width: GRAND.width, height: GRAND.height } })).newPage()
  const connexionEnseignant = await connecter(enseignant, BASE, jeu.comptes.enseignant, process.env.E2E_MOT_DE_PASSE)
  const connexionApprenant = await connecter(apprenant, BASE, jeu.comptes.etudiant, process.env.E2E_MOT_DE_PASSE)
  const lectures = {}
  let echec = null
  if (!connexionEnseignant.connecte) echec = `connexion de l’enseignant refusée : ${connexionEnseignant.alerte}`
  else if (!connexionApprenant.connecte) echec = `connexion de l’apprenant refusée : ${connexionApprenant.alerte}`
  if (!echec) {
    try {
      echec = await parcourir(enseignant, apprenant, lectures)
    } catch (erreur) {
      echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
      await apprenant.screenshot({ path: join(dossier, `erreur-apprenant_${GRAND.nom}.png`), fullPage: true }).catch(() => {})
    }
  }
  resultats.push({ taille: GRAND.nom, echec, lectures, constats: constater(lectures) })
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'ouverture-chapitre.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumeOuvertureChapitre(resultats)
writeFileSync(join(sortie, 'ouverture-chapitre.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

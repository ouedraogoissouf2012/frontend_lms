// #913 (F3, lms_backend#1975) — la fiche de classe de l'apprenant, dans les DEUX volets, à 1920 puis à 390 px. Le jeu
// (e2e/fiche-de-classe.php) a monté une classe au programme dans chaque école ; ce parcours la lit par l'écran.
//
// Pour chaque école : l'apprenant se connecte UNE fois, puis, à chaque taille : Mes Cours, « Mes classes », le lien
// au nom de la classe ; la réponse du serveur (le CORPS de GET /lms/classes/{id}/programme) est lue, et l'écran
// comparé à ce qu'elle dit des éléments du jeu (statuts, assiduité, enregistrements, manques, heure de l'école).
// - École LMS, 1920 : « Voir l'enregistrement » de la séance manquée, dans « Ce que vous avez manqué » : la leçon
//   s'ouvre sur SON chapitre ; de retour, le serveur le dit ouvert et le bouton devient « Revoir l'enregistrement ».
// - École LMS, 390 : « Fiche de séance » de la séance à venir ; puis, semaine dépliée au doigt, « Voir
//   l'enregistrement » de la séance suivie, qui ouvre SON chapitre.
// - École KLASSCI : ni assiduité, ni période ; les manques ne sont que des évaluations.
// - À 390 : aucun défilement de côté.
// Captures pleine page en clair et en sombre, mêmes noms avant/après.
//
// Usage : node e2e/parcours-fiche-de-classe.mjs <jeu.json> <jeu-klassci.json> <fiche-de-classe-prepare.json> <sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { constater, heureAttendue, resumeFicheDeClasse } from './fiche-de-classe.mjs'

const [fichierJeu, fichierJeuKlassci, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierJeuKlassci || !fichierPrepare || !sortie) {
  console.error('usage : parcours-fiche-de-classe.mjs <jeu.json> <jeu-klassci.json> <fiche-de-classe-prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeux = { lms: JSON.parse(readFileSync(fichierJeu, 'utf8')), klassci: JSON.parse(readFileSync(fichierJeuKlassci, 'utf8')) }
const dossier = join(sortie, 'captures', 'fiche-de-classe')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculerLeTheme = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, nom) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculerLeTheme(page, sombre)
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(dossier, `${nom}_${theme}.png`), fullPage: true })
  }
  await basculerLeTheme(page, false)
}

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const visible = (loc, ms = ATTENTE) => loc.waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false)
const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)
const estLaFiche = (r, id) => r.request().method() === 'GET' && new URL(r.url()).pathname.endsWith(`/lms/classes/${id}/programme`)
const adresse = (page) => { const u = new URL(page.url()); return `${u.pathname}${u.search}` }

/** La fenêtre « Rejoindre le cours » (#859) s'ouvre d'elle-même si une visio est à reprendre : on en sort (#899). */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await visible(bouton, 3000)) await bouton.click()
}

/** Le décalage du fuseau à un instant (« GMT », « GMT+1 »), calculé comme le front, par Intl. */
function decalage(fuseau, instant) {
  const date = new Date(instant)
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: fuseau, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(date).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]))
  const minutes = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(date.getTime() / 60000) * 60000) / 60000)
  if (minutes === 0) return 'GMT'
  const h = Math.floor(Math.abs(minutes) / 60); const m = Math.abs(minutes) % 60
  return `GMT${minutes > 0 ? '+' : '-'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`
}

/** Les éléments du serveur, par titre. */
function parTitre(fiche) {
  const elements = {}
  for (const s of fiche?.semaines ?? []) for (const e of [...s.seances, ...s.evaluations]) elements[e.titre] = e
  return elements
}

/** L'écran : chaque ligne du programme (même repliée), et « Ce que vous avez manqué ». */
const lireLEcran = (page) => page.evaluate(() => {
  const texte = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const lignes = [...document.querySelectorAll('[data-test="fiche-ligne"]')].map((l) => ({
    titre: texte(l.querySelector('[data-test="fiche-ligne-titre"]')),
    genre: l.dataset.genre,
    heure: texte(l.querySelector('.ligne-heure')),
    puces: [...l.querySelectorAll('[data-test="fiche-puce"]')].map(texte),
    geste: texte(l.querySelector('[data-geste]')) || null,
    facultatif: l.querySelector('[data-test="fiche-facultatif"]') !== null,
    raison: l.querySelector('[data-test="fiche-raison"]') !== null,
  }))
  const manques = [...document.querySelectorAll('[data-test="fiche-manque"]')].map((m) => ({
    titre: texte(m.querySelector('[data-test="fiche-manque-titre"]')),
    geste: texte(m.querySelector('[data-geste]')) || null,
  }))
  return {
    // Le titre de la FICHE (#fiche-titre) : au grand écran, le bandeau de l'appli porte aussi un h1 (titre de la route).
    titre: texte(document.querySelector('#fiche-titre')),
    fuseau: texte(document.querySelector('[data-test="fiche-fuseau"]')),
    periodeAffichee: document.querySelector('[data-test="fiche-periode"]') !== null,
    lignes, manques,
    largeur: { document: document.documentElement.scrollWidth, fenetre: window.innerWidth },
  }
})

/** Mes Cours → « Mes classes » → la fiche ; rend la réponse du serveur (corps) et l'écran lu. */
async function ouvrirLaFiche(page, classe, lu) {
  await page.goto(`${BASE}/student/courses`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  const lien = page.locator('[data-test="mes-classes"]').getByRole('link', { name: classe.libelle, exact: true })
  lu.lien = await visible(lien)
  if (!lu.lien) return null
  const reponse = page.waitForResponse((r) => estLaFiche(r, classe.id), { timeout: ATTENTE }).catch(() => null)
  await lien.click()
  const lue = await reponse
  await page.waitForURL((u) => u.pathname === `/student/classes/${classe.id}`, { timeout: ATTENTE }).catch(() => {})
  lu.adresse = new URL(page.url()).pathname
  const corps = lue ? await lue.json().catch(() => null) : null
  lu.reponse = { statut: lue?.status() ?? null, lecteur: corps?.data?.lecteur ?? null, periode: corps?.data ? corps.data.periode : undefined }
  await visible(page.locator('[data-test="fiche-programme"]'))
  await nePasRejoindre(page)
  return corps?.data ?? null
}

/** Suit un lien d'enregistrement : l'adresse d'arrivée et le titre du chapitre affiché. */
async function suivreLEnregistrement(page, lienLoc) {
  await lienLoc.scrollIntoViewIfNeeded()
  await lienLoc.click()
  await page.waitForURL((u) => u.pathname.startsWith('/student/lessons/'), { timeout: ATTENTE }).catch(() => {})
  const titre = page.locator('h2.chapter-title').first()
  const vu = await visible(titre)
  await page.waitForTimeout(1500)
  return { adresse: adresse(page), chapitre: vu ? (await titre.innerText()).trim() : null }
}

/** La ligne du programme d'un titre ; sa semaine est dépliée AU DOIGT (clic sur son résumé) si elle est repliée. */
async function laLigne(page, titre) {
  const ligne = page.locator('[data-test="fiche-ligne"]', { has: page.locator('[data-test="fiche-ligne-titre"]', { hasText: titre }) }).first()
  const semaine = page.locator('[data-test="fiche-semaine"]', { has: ligne })
  if (!(await semaine.evaluate((d) => d.open).catch(() => true))) {
    await semaine.locator('summary').scrollIntoViewIfNeeded()
    await semaine.locator('summary').click()
  }
  return ligne
}

function lireLaLecture(volet, prepare, fiche, ecran) {
  const elements = parTitre(fiche)
  const p = prepare[volet]
  const cles = volet === 'lms'
    ? { ...p.seances, eval_manquee: p.evaluations.manquee, eval_a_venir: p.evaluations.a_venir }
    : { ...p.seances, eval_manquee: p.evaluations.manquee }
  const lignes = {}
  const serveur = {}
  for (const [cle, { titre }] of Object.entries(cles)) {
    lignes[cle] = ecran.lignes.find((l) => l.titre === titre) ?? null
    const e = elements[titre]
    serveur[cle] = e ? { statut: e.statut, assiduite: e.assiduite ?? null, enregistrement: e.enregistrement?.etat ?? null, ouvert: e.enregistrement?.ouvert ?? null } : null
  }
  const aVenir = elements[p.seances.a_venir.titre]
  const titresDuJeu = new Set(Object.values(cles).map((c) => c.titre))
  return {
    titre: ecran.titre, fuseau: ecran.fuseau, periodeAffichee: ecran.periodeAffichee, largeur: ecran.largeur, lignes, serveur,
    manques: ecran.manques.map((m) => m.titre).filter((t) => titresDuJeu.has(t)),
    manquesGenres: ecran.manques.map((m) => ecran.lignes.find((l) => l.titre === m.titre)?.genre ?? elementGenre(elements[m.titre])),
    pucesDesSeances: ecran.lignes.filter((l) => l.genre === 'seance').flatMap((l) => l.puces),
    attendu: {
      id: p.classe.id, libelle: fiche?.classe?.libelle ?? p.classe.libelle,
      decalage: fiche ? decalage(fiche.fuseau, aVenir?.debut ?? new Date().toISOString()) : null,
      heureAVenir: fiche && aVenir ? heureAttendue(aVenir.debut, aVenir.fin, fiche.fuseau) : null,
      manques: volet === 'lms' ? [p.seances.manquee.titre, p.evaluations.manquee.titre] : undefined,
      evaluationManquee: p.evaluations.manquee.titre,
    },
  }
}

const elementGenre = (e) => (e ? ('ouverture' in e ? 'evaluation' : 'seance') : null)
const lien = (e) => (e?.enregistrement?.lecon_id ? `/student/lessons/${e.enregistrement.lecon_id}?chapitre=${e.enregistrement.chapitre_id}` : null)

/** Les gestes de l'école LMS, à une taille ; `lu` est complété. */
async function lesGestes(page, taille, prepare, fiche, lu) {
  const p = prepare.lms
  const elements = parTitre(fiche)
  if (taille.nom === 'grand') {
    lu.attendu.adresseManquee = lien(elements[p.seances.manquee.titre])
    lu.attendu.chapitreManquee = p.seances.manquee.chapitre_titre
    const manque = page.locator('[data-test="fiche-manque"]', { has: page.locator('[data-test="fiche-manque-titre"]', { hasText: p.seances.manquee.titre }) })
    lu.enregistrement = await suivreLEnregistrement(page, manque.locator('[data-geste="enregistrement"]'))
    await capturerLesDeuxThemes(page, 'lms-chapitre_grand')
    const retour = await ouvrirLaFiche(page, p.classe, {})
    const relu = parTitre(retour)[p.seances.manquee.titre]
    const geste = await page.locator('[data-test="fiche-manque"]', { has: page.locator('[data-test="fiche-manque-titre"]', { hasText: p.seances.manquee.titre }) })
      .locator('[data-geste]').innerText().catch(() => null)
    lu.ouvert = { serveur: relu?.enregistrement?.ouvert ?? null, geste: geste?.trim() ?? null }
    return
  }
  lu.attendu.adresseAVenir = `/seances/${p.seances.a_venir.id}`
  const aVenir = await laLigne(page, p.seances.a_venir.titre)
  await aVenir.locator('[data-geste="fiche"]').scrollIntoViewIfNeeded()
  await aVenir.locator('[data-geste="fiche"]').click()
  await page.waitForURL((u) => u.pathname.startsWith('/seances/'), { timeout: ATTENTE }).catch(() => {})
  await nePasRejoindre(page)
  lu.ficheDeSeance = { adresse: new URL(page.url()).pathname, titre: await visible(page.getByText(p.seances.a_venir.titre).first()) }
  await ouvrirLaFiche(page, p.classe, {})
  lu.attendu.adresseSuivie = lien(elements[p.seances.suivie.titre])
  lu.attendu.chapitreSuivie = p.seances.suivie.chapitre_titre
  const suivie = await laLigne(page, p.seances.suivie.titre)
  lu.enregistrement = await suivreLEnregistrement(page, suivie.locator('[data-geste="enregistrement"]'))
  await capturerLesDeuxThemes(page, 'lms-chapitre_telephone')
}

async function unVolet(navigateur, volet, prepare, resultats) {
  const [premiere] = TAILLES
  const contexte = await navigateur.newContext({ viewport: { width: premiere.width, height: premiere.height } })
  const page = await contexte.newPage()
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeux[volet].comptes.etudiant, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) {
      resultats.push({ qui: `${volet} — connexion`, echec: `connexion refusée : ${alerte}`, constats: [] })
      return
    }
    for (const taille of TAILLES) {
      await page.setViewportSize({ width: taille.width, height: taille.height })
      let echec = null
      let lu = {}
      try {
        const ouverture = {}
        const fiche = await ouvrirLaFiche(page, prepare[volet].classe, ouverture)
        const ecran = fiche ? await lireLEcran(page) : { lignes: [], manques: [] }
        lu = { ...ouverture, ...(fiche ? lireLaLecture(volet, prepare, fiche, ecran) : { attendu: { id: prepare[volet].classe.id } }) }
        if (fiche) await capturerLesDeuxThemes(page, `${volet}-fiche_${taille.nom}`)
        if (fiche && volet === 'lms') await lesGestes(page, taille, prepare, fiche, lu)
      } catch (erreur) {
        echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
        await page.screenshot({ path: join(dossier, `erreur-${volet}_${taille.nom}.png`), fullPage: true }).catch(() => {})
      }
      resultats.push({ qui: `${volet === 'lms' ? 'École LMS' : 'École KLASSCI'} — ${taille.nom}`, echec, lu, constats: constater(volet, taille.nom, lu) })
    }
  } finally {
    await contexte.close()
  }
}

const navigateur = await chromium.launch()
const resultats = []
try {
  const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
  for (const volet of ['lms', 'klassci']) await unVolet(navigateur, volet, prepare, resultats)
} catch (erreur) {
  resultats.push({ qui: 'jeu', echec: `préparation illisible : ${journalDeLErreur(erreur)}`, constats: [] })
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'fiche-de-classe.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumeFicheDeClasse(resultats)
writeFileSync(join(sortie, 'fiche-de-classe.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

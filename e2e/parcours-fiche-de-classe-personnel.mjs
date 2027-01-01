// #913 (F5a, lms_backend#1983) — l'onglet « Programme » de la fiche de classe, vue du PERSONNEL, à 1920 puis à 390 px.
// Le jeu (e2e/fiche-de-classe-personnel.php) a monté une classe au programme avec ses chiffres (école créée depuis le
// LMS) et une séance de l'enseignant KLASSCI ; ce parcours les lit par l'écran.
//
// Trois comptes, chacun connecté UNE fois : l'enseignant de l'école LMS, l'admin de cette école, l'enseignant KLASSCI.
// À chaque taille : /classes/{id} (identifiant de l'espace source, celui de la route du personnel), l'onglet
// « Programme » ; la réponse du serveur (le CORPS de GET /lms/classes/{id}/programme) est lue, puis l'écran : chaque
// ligne du programme (titre, chiffres, mention « réservés », geste et son adresse). La semaine de la séance de
// l'enseignant est dépliée AU DOIGT, puis sa liste d'absents. Pour l'enseignant LMS, « Toute la classe » est ensuite
// pressé et relu. Captures pleine page en clair et en sombre, mêmes noms avant/après.
//
// Usage : node e2e/parcours-fiche-de-classe-personnel.mjs <jeu.json> <jeu-klassci.json> <fiche-personnel-prepare.json> <sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { constater, resumeFicheDuPersonnel } from './fiche-de-classe-personnel.mjs'

const [fichierJeu, fichierJeuKlassci, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierJeuKlassci || !fichierPrepare || !sortie) {
  console.error('usage : parcours-fiche-de-classe-personnel.mjs <jeu.json> <jeu-klassci.json> <fiche-personnel-prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeux = { lms: JSON.parse(readFileSync(fichierJeu, 'utf8')), klassci: JSON.parse(readFileSync(fichierJeuKlassci, 'utf8')) }
const dossier = join(sortie, 'captures', 'fiche-personnel')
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

/** La fenêtre « Rejoindre le cours » (#859) s'ouvre d'elle-même si une visio est à reprendre : on en sort (#899). */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await visible(bouton, 3000)) await bouton.click()
}

/** Les chiffres du serveur, par titre. */
function chiffresParTitre(fiche) {
  const elements = {}
  for (const s of fiche?.semaines ?? []) for (const e of [...s.seances, ...s.evaluations]) elements[e.titre] = e.chiffres ?? null
  return elements
}

/** L'écran : chaque ligne du programme (même repliée), la portée, les liens, et tout « % » du programme. */
const lireLEcran = (page) => page.evaluate(() => {
  const texte = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const programme = document.querySelector('[data-test="classe-programme"]')
  const lignes = [...(programme?.querySelectorAll('[data-test="fiche-ligne"]') ?? [])].map((l) => {
    const geste = l.querySelector('[data-geste]')
    return {
      titre: texte(l.querySelector('[data-test="fiche-ligne-titre"]')),
      chiffres: [...l.querySelectorAll('[data-test="fiche-chiffre"]')].map(texte),
      reserve: l.querySelector('[data-test="fiche-chiffres-reserves"]') !== null,
      geste: geste ? { texte: texte(geste), href: geste.getAttribute('href') } : null,
    }
  })
  const boutons = [...(programme?.querySelectorAll('[data-test="fiche-portee"] button') ?? [])]
  return {
    lignes,
    portee: { boutons: boutons.map(texte), presse: texte(boutons.find((b) => b.getAttribute('aria-pressed') === 'true')) || null },
    liens: [...(programme?.querySelectorAll('a[href]') ?? [])].map((a) => a.getAttribute('href')),
    pourcent: texte(programme).includes('%'),
    largeur: { document: document.documentElement.scrollWidth, fenetre: window.innerWidth },
    // La page défile dans `.content-area` (DashboardLayout), pas dans le document : les deux sont mesurés (#870).
    debordePage: [document.querySelector('.content-area'), document.documentElement].some((z) => z && z.scrollWidth > z.clientWidth + 1),
  }
})

/** /classes/{id}, puis l'onglet « Programme » ; rend le corps de la réponse du serveur. */
async function ouvrirLOnglet(page, classe, lu) {
  await page.goto(`${BASE}/classes/${classe.id}`, { waitUntil: 'domcontentloaded' })
  await attendreRendu(page)
  await nePasRejoindre(page)
  const onglet = page.locator('.tabs-nav').getByRole('button', { name: 'Programme', exact: true })
  lu.onglet = await visible(onglet)
  if (!lu.onglet) return null
  const reponse = page.waitForResponse((r) => estLaFiche(r, classe.id), { timeout: ATTENTE }).catch(() => null)
  await onglet.click()
  const lue = await reponse
  const corps = lue ? await lue.json().catch(() => null) : null
  lu.reponse = { statut: lue?.status() ?? null, lecteur: corps?.data?.lecteur ?? null }
  await visible(page.locator('[data-test="classe-programme"] [data-test="fiche-programme"]'))
  await nePasRejoindre(page)
  return corps?.data ?? null
}

/**
 * La ligne d'un titre ; sa semaine est dépliée AU DOIGT (clic sur son résumé) si elle est repliée. La semaine est
 * cherchée d'abord, puis la ligne EN ELLE : un `has` relatif ne voit que les descendants.
 */
async function laLigne(page, titre) {
  const duTitre = page.locator('[data-test="fiche-ligne-titre"]', { hasText: titre })
  const semaine = page.locator('[data-test="classe-programme"] [data-test="fiche-semaine"]', { has: duTitre }).first()
  const ligne = semaine.locator('[data-test="fiche-ligne"]', { has: duTitre }).first()
  if (!(await semaine.evaluate((d) => d.open).catch(() => true))) {
    await semaine.locator('summary.semaine-tete').scrollIntoViewIfNeeded()
    await semaine.locator('summary.semaine-tete').click()
  }
  return ligne
}

/** Déplie la liste des absents de la séance de l'enseignant et la lit. */
async function lesAbsents(page, titre) {
  const ligne = await laLigne(page, titre)
  const absents = ligne.locator('[data-test="fiche-absents"]')
  if (!(await visible(absents.locator('summary'), 5000))) return null
  await absents.locator('summary').scrollIntoViewIfNeeded()
  await absents.locator('summary').click()
  await visible(absents.locator('[data-test="fiche-absent"]').first(), 5000)
  return (await absents.locator('[data-test="fiche-absent"]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
}

const parCle = (ecran, titres) => Object.fromEntries(Object.entries(titres).map(([cle, titre]) => [cle, ecran.lignes.find((l) => l.titre === titre) ?? null]))

/** Les titres du jeu, par clé de constat. */
function titresDu(volet, p) {
  if (volet === 'klassci') return { passee: p.seances.passee.titre }
  return {
    sienne: p.seances.sienne.titre, collegue: p.seances.collegue.titre, aVenir: p.seances.a_venir.titre,
    evSienne: p.evaluations.sienne.titre, evCollegue: p.evaluations.collegue.titre,
  }
}

async function uneTaille(page, persona, prepare, taille) {
  const p = prepare[persona.volet]
  const lu = { attendu: { lecteur: persona.lecteur, sienne: p.seances.sienne?.id, evSienne: p.evaluations?.sienne?.id } }
  const fiche = await ouvrirLOnglet(page, p.classe, lu)
  if (!fiche) return lu
  const titres = titresDu(persona.volet, p)
  const chiffres = chiffresParTitre(fiche)
  lu.serveur = Object.fromEntries(Object.entries(titres).map(([cle, titre]) => [cle, titre in chiffres ? chiffres[titre] : undefined]))
  if (persona.volet === 'lms') lu.absents = await lesAbsents(page, titres.sienne)
  const ecran = await lireLEcran(page)
  Object.assign(lu, { lignes: parCle(ecran, titres), portee: ecran.portee, liens: ecran.liens, pourcent: ecran.pourcent, largeur: ecran.largeur, debordePage: ecran.debordePage })
  await capturerLesDeuxThemes(page, `${persona.qui}_${taille.nom}`)
  if (persona.qui !== 'lms-formateur') return lu
  const classe = page.locator('[data-test="fiche-portee"]').getByRole('button', { name: 'Toute la classe', exact: true })
  if (await visible(classe, 5000)) {
    await classe.click()
    await page.waitForTimeout(300)
    const apres = await lireLEcran(page)
    lu.classe = { ...parCle(apres, { collegue: titres.collegue, evCollegue: titres.evCollegue }), presse: apres.portee.presse }
    await laLigne(page, titres.collegue)
    await capturerLesDeuxThemes(page, `${persona.qui}-classe_${taille.nom}`)
  }
  return lu
}

const PERSONAS = Object.freeze([
  { qui: 'lms-formateur', volet: 'lms', compte: 'enseignant', lecteur: 'formateur', titre: 'École LMS — enseignant' },
  { qui: 'lms-gestion', volet: 'lms', compte: 'admin', lecteur: 'gestion', titre: 'École LMS — gestion (admin)' },
  { qui: 'klassci-formateur', volet: 'klassci', compte: 'enseignant', lecteur: 'formateur', titre: 'École KLASSCI — enseignant' },
])

async function unCompte(navigateur, persona, prepare, resultats) {
  const [premiere] = TAILLES
  const contexte = await navigateur.newContext({ viewport: { width: premiere.width, height: premiere.height } })
  const page = await contexte.newPage()
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeux[persona.volet].comptes[persona.compte], process.env.E2E_MOT_DE_PASSE)
    if (!connecte) {
      resultats.push({ qui: `${persona.titre} — connexion`, echec: `connexion refusée : ${alerte}`, constats: [] })
      return
    }
    for (const taille of TAILLES) {
      await page.setViewportSize({ width: taille.width, height: taille.height })
      let echec = null
      let lu = {}
      try {
        lu = await uneTaille(page, persona, prepare, taille)
      } catch (erreur) {
        echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
        await page.screenshot({ path: join(dossier, `erreur-${persona.qui}_${taille.nom}.png`), fullPage: true }).catch(() => {})
      }
      resultats.push({ qui: `${persona.titre} — ${taille.nom}`, echec, lu, constats: constater(persona.qui, taille.nom, lu) })
    }
  } finally {
    await contexte.close()
  }
}

const navigateur = await chromium.launch()
const resultats = []
try {
  const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
  for (const persona of PERSONAS) await unCompte(navigateur, persona, prepare, resultats)
} catch (erreur) {
  resultats.push({ qui: 'jeu', echec: `préparation illisible : ${journalDeLErreur(erreur)}`, constats: [] })
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'fiche-personnel.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumeFicheDuPersonnel(resultats)
writeFileSync(join(sortie, 'fiche-personnel.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

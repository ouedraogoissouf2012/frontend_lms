// #778 — parcours « largeur des formulaires » : chaque écran à formulaire (e2e/formulaires.mjs), à deux tailles
// (grand écran, téléphone), mesuré au rendu et capturé. Les captures portent le même nom avant et après une
// correction : la paire se compare directement (`captures/formulaires/<écran>_<taille>.png`).
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, le dossier de sortie. Mot de passe et supradmin : environnement du job.
// Sorties : formulaires.json, formulaires.md, captures. Code de sortie 1 dès qu'un écran est ROUGE.
//
// Usage : node e2e/parcours-formulaires.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { ECRANS, TAILLES, cheminConcret, mesurerLesFormulaires, nomDeCapture, resumeMarkdown, verdictDeMesure, verdictSansMesure } from './formulaires.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) { console.error('usage : parcours-formulaires.mjs <jeu.json> <sortie>'); process.exit(2) }
const BASE = 'http://127.0.0.1:4173'
const MOT_DE_PASSE = process.env.E2E_MOT_DE_PASSE
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
mkdirSync(join(sortie, 'captures', 'formulaires'), { recursive: true })

const emailDe = (compte) => (compte === 'supradmin' ? process.env.E2E_SUPRADMIN_EMAIL : jeu.comptes?.[compte])
const echapper = (texte) => texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Fait paraître le formulaire. Rend `{ echec, remarques }` : `echec` est la raison d'un échec (ou null), `remarques`
 * ce que le parcours a dû contourner — dit dans le rapport, jamais tu.
 */
async function ouvrir(page, gestes = []) {
  const remarques = []
  for (const geste of gestes) {
    const libelle = geste.bouton ? `bouton « ${geste.bouton} »` : geste.selecteur
    const cible = geste.selecteur
      ? page.locator(geste.selecteur).first()
      // Le nom accessible peut commencer par le glyphe d'une icône (`<i class="fa fa-plus">` : un caractère privé du
      // ::before) : tout ce qui n'est ni lettre ni chiffre est toléré en tête, jamais un autre mot.
      : page.getByRole('button', { name: new RegExp(`^[^\\p{L}\\p{N}]*${echapper(geste.bouton)}`, 'u') }).first()
    const vu = await cible.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)
    if (!vu) return { echec: `geste d’ouverture introuvable : ${libelle}`, remarques }
    const refus = await cible.click({ timeout: 5000 }).then(() => null, (e) => e)
    if (refus) {
      // Au téléphone, un élément fixe (la barre de navigation du bas) peut couvrir le bouton : le clic réel est
      // intercepté. La LARGEUR du formulaire reste mesurable — on l'ouvre par l'événement — et la gêne est rapportée.
      // « <a class="nav-item">…</a> from <nav class="bottom-nav">…</nav> subtree intercepts » : le conteneur fait foi.
      const message = String(refus.message)
      const couvreur = /from <([a-z]+)[^>]*?class="([^"]+)"/.exec(message) ?? /<([a-z]+)[^>]*?class="([^"]+)"[^>]*>[^\n]*intercepts pointer events/.exec(message)
      remarques.push(`${libelle} couvert${couvreur ? ` par ${couvreur[1]}.${couvreur[2].split(' ')[0]}` : ''} : ouvert par événement`)
      await cible.dispatchEvent('click')
    }
    await page.waitForTimeout(500)
  }
  return { echec: null, remarques }
}

/** Mesure un écran à une taille, avec sa capture. */
async function mesurerEcran(page, ecran, taille, chemin) {
  await page.setViewportSize({ width: taille.width, height: taille.height })
  await page.goto(`${BASE}${chemin}`, { waitUntil: 'domcontentloaded' }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(500)
  const { echec, remarques } = await ouvrir(page, ecran.ouvrir)
  const remarque = remarques.join(' ; ') || null
  const capture = nomDeCapture(ecran, taille)
  await page.screenshot({ path: join(sortie, 'captures', capture) }).catch(() => {})
  if (echec) return ecran.facultatif ? { verdict: 'NON TESTÉ', defaut: `${echec} (${ecran.facultatif})`, remarque, capture } : { verdict: 'ROUGE', defaut: echec, remarque, capture }
  const mesures = await page.evaluate(mesurerLesFormulaires)
  return { ...verdictDeMesure(ecran, mesures), parts: mesures.map((m) => m.part).join(' / ') || null, mesures, remarque, capture }
}

/** Un écran qui lève une erreur devient un ROUGE motivé : le rapport est toujours écrit, jamais un plantage muet. */
const sansPlantage = (promesse) =>
  promesse.catch((e) => ({ verdict: 'ROUGE', defaut: `erreur du parcours : ${String(e?.message ?? e).split('\n')[0].slice(0, 200)}` }))

const navigateur = await chromium.launch()
const resultats = []
const comptes = [...new Set(ECRANS.map((e) => e.compte))]

for (const compte of comptes) {
  const ecrans = ECRANS.filter((e) => e.compte === compte)
  const contexte = await navigateur.newContext()
  const page = await contexte.newPage()
  let refus = null
  if (compte !== 'public') {
    const email = emailDe(compte)
    const { connecte, alerte } = email
      ? await connecter(page, BASE, email, MOT_DE_PASSE).catch((e) => ({ connecte: false, alerte: String(e?.message ?? e).split('\n')[0] }))
      : { connecte: false, alerte: 'compte absent du jeu' }
    if (!connecte) refus = `connexion de « ${compte} » impossible : ${alerte || 'aucun message'}`
  }
  for (const ecran of ecrans) {
    for (const taille of TAILLES) {
      const cas = { ecran: ecran.id, compte, taille: taille.nom, chemin: ecran.chemin }
      const sansMesure = verdictSansMesure(ecran)
      if (sansMesure) { resultats.push({ ...cas, ...sansMesure }); continue }
      if (refus) { resultats.push({ ...cas, verdict: 'ROUGE', defaut: refus }); continue }
      const chemin = cheminConcret(ecran, jeu)
      if (!chemin) { resultats.push({ ...cas, verdict: 'ROUGE', defaut: 'donnée du jeu manquante pour ce chemin' }); continue }
      resultats.push({ ...cas, ...(await sansPlantage(mesurerEcran(page, ecran, taille, chemin))) })
    }
  }
  await contexte.close()
}
await navigateur.close()

writeFileSync(join(sortie, 'formulaires.json'), JSON.stringify(resultats, null, 2))
writeFileSync(join(sortie, 'formulaires.md'), resumeMarkdown(resultats))
const rouges = resultats.filter((r) => r.verdict === 'ROUGE')
console.log(`#778 largeur des formulaires : ${resultats.length} mesures, ${rouges.length} ROUGE`)
for (const r of rouges) console.log(`  ROUGE ${r.ecran} (${r.taille}) : ${r.defaut}`)
process.exit(rouges.length ? 1 : 0)

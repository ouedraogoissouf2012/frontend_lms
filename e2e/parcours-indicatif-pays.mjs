// #865 T53 (recette du 22/12, décision du user du 01/01/2027) — le sélecteur d'indicatif du téléphone sur
// /ouvrir-une-ecole, pour un anonyme, thèmes du SYSTÈME clair et sombre, à 1920 et à 390 : le bouton « +225 » par
// défaut ; la liste de tous les pays, avec sa recherche (combobox relié, focus à l'ouverture, contraste ≥ 4,5:1, rien
// hors de la fenêtre) ; « burk » → Burkina Faso, Entrée, « +226 », focus rendu ; Échap ferme. Puis, au téléphone, le
// corps de chaque POST : l'indicatif choisi précède le numéro, un préfixe saisi n'est pas doublé, un autre indicatif
// saisi est gardé et le bouton le suit ; enfin 40 caractères au plus, indicatif compris. Chaque POST est INTERCEPTÉ
// (page.route) et reçoit une 422 simulée, déclarée : aucun envoi réel. Les jugements sont dans indicatif-pays.mjs.
//
// Usage : node e2e/parcours-indicatif-pays.mjs <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CHARGEURS, STABILISATION_MS } from './demandes.mjs'
import { REPONSE_422, SCHEMAS, controlerLesContrastes, saisieValide } from './ouvrir-une-ecole.mjs'
import { saisirLaDemande } from './saisie-demande.mjs'
import {
  ATTENDU_T53, CAPTURES_T53, CHEMIN, SAISIES_T53, SAISIE_TROP_LONGUE, TAILLES_T53, controlerLaFermeture, controlerLaListe,
  controlerLaLongueur, controlerLaRecherche, controlerLeBouton, controlerLeTelephone, nomDeCaptureT53, resumeMarkdownT53,
} from './indicatif-pays.mjs'

const [sortie] = process.argv.slice(2)
if (!sortie) { console.error('usage : parcours-indicatif-pays.mjs <sortie>'); process.exit(2) }
const BASE = 'http://127.0.0.1:4173'
const BOUTON = '#telephone_demandeur-indicatif'
const RECHERCHE = '#telephone_demandeur-indicatif-recherche'
const LISTE = '#telephone_demandeur-indicatif-liste'
mkdirSync(join(sortie, 'captures', 'indicatif-pays'), { recursive: true })

const controles = []
const captures = []
const noter = (controle, defaut, mesure = null) => controles.push({ controle, verdict: defaut ? 'ROUGE' : 'VERT', defaut: defaut || null, mesure })

async function attendreSansChargeur(page) {
  for (const selecteur of CHARGEURS) await page.locator(selecteur).first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(STABILISATION_MS)
}

/** La page, la partie facultative ouverte (le téléphone et son indicatif y sont rangés). */
async function ouvrir(page, t) {
  await page.setViewportSize({ width: t.width, height: t.height })
  await page.goto(`${BASE}${CHEMIN}`, { waitUntil: 'domcontentloaded' }).catch(() => {})
  await page.locator('form button[aria-expanded]').first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {})
  await attendreSansChargeur(page)
  await page.locator('form button[aria-expanded]').first().click({ timeout: 5000 }).catch(() => {})
}

/** Lu dans la page : le bouton, la liste, le focus ; couleurs normalisées en rgb() par un canevas. */
function mesurer({ bouton, recherche, liste }) {
  const toile = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const enRgb = (couleur) => {
    toile.clearRect(0, 0, 1, 1)
    toile.fillStyle = 'rgba(0, 0, 0, 0)'
    toile.fillStyle = couleur
    toile.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = toile.getImageData(0, 0, 1, 1).data
    return a === 255 ? `rgb(${r}, ${g}, ${b})` : null
  }
  const visible = (el) => Boolean(el) && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  const normal = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const fondDe = (el) => { for (let x = el; x; x = x.parentElement) { const f = enRgb(getComputedStyle(x).backgroundColor); if (f) return f } return null }
  const b = document.querySelector(bouton)
  const r = document.querySelector(recherche)
  const l = document.querySelector(liste)
  const options = visible(l) ? [...l.querySelectorAll('[role="option"]')] : []
  const lu = (o) => { const [nom, indicatif] = [...o.querySelectorAll('span')].map(normal); return { nom, indicatif } }
  const panneau = l?.parentElement?.getBoundingClientRect()
  const textes = options.filter((o) => { const q = o.getBoundingClientRect(); const z = l.getBoundingClientRect(); return q.bottom > z.top && q.top < z.bottom })
    .flatMap((o) => [...o.querySelectorAll('span')]).map((s) => ({ texte: normal(s), couleur: enRgb(getComputedStyle(s).color), fond: fondDe(s), surDegrade: false }))
  const active = r?.getAttribute('aria-activedescendant')
  return {
    bouton: visible(b) ? { texte: normal(b), nom: b.getAttribute('aria-label') ?? normal(b), expanded: b.getAttribute('aria-expanded'), popup: b.getAttribute('aria-haspopup') } : null,
    liste: visible(l) ? {
      expanded: b?.getAttribute('aria-expanded') ?? null,
      options: options.map(lu),
      rechercheAuFocus: document.activeElement === r,
      role: r?.getAttribute('role') ?? null,
      relie: Boolean(r) && r.getAttribute('aria-controls') === l.id,
      activeValide: Boolean(active) && Boolean(l.querySelector(`[role="option"][id="${active}"]`)),
      // Entière dans la fenêtre, en largeur ET en hauteur : la liste s'ouvre vers le haut si la place manque en bas.
      dansLaFenetre: Boolean(panneau) && panneau.left >= 0 && panneau.right <= document.documentElement.clientWidth + 1
        && panneau.top >= 0 && panneau.bottom <= window.innerHeight + 1,
    } : null,
    textes,
    listeVisible: visible(l),
    focusSurLeBouton: document.activeElement === b,
  }
}

const mesure = (page) => page.evaluate(mesurer, { bouton: BOUTON, recherche: RECHERCHE, liste: LISTE }).catch((e) => ({ erreur: String(e?.message ?? e).split('\n')[0] }))

async function choisirParRecherche(page, texte) {
  await page.locator(BOUTON).click({ timeout: 5000 }).catch(() => {})
  await page.locator(RECHERCHE).fill(texte, { timeout: 5000 }).catch(() => {})
  await page.locator(RECHERCHE).press('Enter', { timeout: 5000 }).catch(() => {})
}

/** (a) à (d) à une taille : bouton, liste ouverte (capturée), recherche, Entrée, Échap. */
async function leSelecteur(page, schema, t) {
  const cas = `(${schema.nom}, ${t.nom})`
  await ouvrir(page, t)
  const ferme = await mesure(page)
  noter(`bouton ${cas} : (a) « +225 » par défaut, nommé par son pays`, ferme.erreur ?? controlerLeBouton(ferme.bouton), ferme.bouton?.nom ?? null)
  await page.locator(BOUTON).scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {})
  const defilementAvant = await page.evaluate(() => window.scrollY).catch(() => null)
  await page.locator(BOUTON).click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(STABILISATION_MS)
  const ouverte = await mesure(page)
  const defilementApres = await page.evaluate(() => window.scrollY).catch(() => null)
  if (ouverte.liste) ouverte.liste.pageImmobile = defilementAvant !== null && defilementApres === defilementAvant
  noter(`liste ${cas} : (b) tous les pays, recherche reliée et au focus`, ouverte.erreur ?? controlerLaListe(ouverte.liste), ouverte.liste ? `${ouverte.liste.options.length} pays` : null)
  const { defaut, pire } = controlerLesContrastes(ouverte.textes ?? [])
  noter(`liste ${cas} : (b) chaque texte se lit (≥ 4,5:1)`, defaut, pire ? `pire : « ${pire.texte} » ${pire.rapport}:1` : null)
  await page.screenshot({ path: join(sortie, 'captures', nomDeCaptureT53(schema.nom, t.nom)), fullPage: true })
    .then(() => captures.push(nomDeCaptureT53(schema.nom, t.nom))).catch(() => {})
  await page.locator(RECHERCHE).fill(ATTENDU_T53.recherche, { timeout: 5000 }).catch(() => {})
  const trouves = await mesure(page)
  noter(`recherche ${cas} : (c) « ${ATTENDU_T53.recherche} » → ${ATTENDU_T53.trouve}`, trouves.erreur ?? controlerLaRecherche(trouves.liste?.options ?? []))
  await page.locator(RECHERCHE).press('Enter', { timeout: 5000 }).catch(() => {})
  const choisi = await mesure(page)
  noter(`choix ${cas} : (d) Entrée ferme, « ${ATTENDU_T53.indicatifTrouve} », focus rendu`, choisi.erreur ?? controlerLaFermeture(choisi, ATTENDU_T53.indicatifTrouve))
  await page.locator(BOUTON).click({ timeout: 5000 }).catch(() => {})
  await page.locator(RECHERCHE).press('Escape', { timeout: 5000 }).catch(() => {})
  const echap = await mesure(page)
  noter(`Échap ${cas} : (d) ferme sans changer, focus rendu`, echap.erreur ?? controlerLaFermeture(echap, ATTENDU_T53.indicatifTrouve))
}

/** (e) Au téléphone : chaque saisie, son POST intercepté. (f) Le téléphone trop long. */
async function lesEnvois(page, schema) {
  const t = TAILLES_T53.find((x) => x.nom === 'telephone')
  let corps = null
  await page.route('**/school-requests', (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    try { corps = route.request().postDataJSON() } catch { corps = null }
    return route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify(REPONSE_422) })
  })
  for (const s of SAISIES_T53) {
    corps = null
    await ouvrir(page, t)
    if (s.recherche) await choisirParRecherche(page, s.recherche)
    // #865 E01 : le type d'établissement est exigé, en boutons radio ; sans lui, la page refuse l'envoi (aucun POST).
    await saisirLaDemande(page, { ...saisieValide(schema.nom), telephone_demandeur: s.saisie })
    await page.locator('form button[type="submit"]').first().click({ timeout: 5000 }).catch(() => {})
    await attendreSansChargeur(page)
    const lu = await mesure(page)
    noter(`envoi (${schema.nom}) : (e) ${s.cas}`, controlerLeTelephone(corps, s, lu.bouton?.texte ?? null), corps?.telephone_demandeur ?? null)
  }
  await ouvrir(page, t)
  await page.locator('#telephone_demandeur').fill(SAISIE_TROP_LONGUE, { timeout: 5000 }).catch(() => {})
  await page.locator('#telephone_demandeur').press('Tab', { timeout: 5000 }).catch(() => {})
  const long = await page.evaluate(() => {
    const champ = document.querySelector('#telephone_demandeur')
    const message = document.getElementById(champ?.getAttribute('aria-describedby') ?? '')
    return { invalide: champ?.getAttribute('aria-invalid') === 'true', message: message ? message.textContent.replace(/\s+/g, ' ').trim() : null }
  }).catch(() => ({ invalide: false, message: null }))
  noter(`longueur (${schema.nom}) : (f) 40 caractères au plus, indicatif compris`, controlerLaLongueur(long), long.message)
  await page.unroute('**/school-requests')
}

const navigateur = await chromium.launch()
for (const schema of SCHEMAS) {
  const contexte = await navigateur.newContext({ colorScheme: schema.colorScheme })
  const page = await contexte.newPage()
  for (const t of TAILLES_T53) await leSelecteur(page, schema, t)
  await lesEnvois(page, schema)
  await contexte.close()
}
await navigateur.close()

writeFileSync(join(sortie, 'indicatif-pays.json'), JSON.stringify({ controles, captures }, null, 2))
writeFileSync(join(sortie, 'indicatif-pays.md'), resumeMarkdownT53(controles, captures))
const rouges = controles.filter((c) => c.verdict === 'ROUGE')
console.log(`#865 T53 indicatif : ${controles.length} contrôles, ${rouges.length} ROUGE, ${captures.length}/${CAPTURES_T53} captures`)
for (const r of rouges) console.log(`  ROUGE ${r.controle} : ${r.defaut}`)
process.exit(rouges.length || captures.length !== CAPTURES_T53 ? 1 : 0)

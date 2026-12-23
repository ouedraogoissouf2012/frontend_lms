// #856 (remarque n° 6 du test 2) — parcours « Rejoindre une classe » selon la maquette validée par le user (15/12), au
// rendu (Chromium), sur le serveur E2E de la CI (jamais la prod). Les jugements sont dans rejoindre-une-classe.mjs.
//
// Mise en place par l'API, avec le compte admin du jeu : DEUX classes dédiées (« 856 A E2E », « 856 B E2E ») et leurs
// codes, pour ne rien changer aux classes du jeu que les autres parcours lisent. Puis l'apprenant 1 se connecte par
// l'écran et ouvre la page :
//   - saisie       : la page ouverte ;
//   - refuse       : un code qui n'ouvre aucune classe → 404 ;
//   - rejointe     : le code de A → 201, validée ;
//   - deja_inscrit : « Rejoindre une autre classe », puis le code de A redonné → 200 ;
//   - en_attente   : le réglage d'école `inscriptions_a_valider` est mis à vrai, puis le code de B → 201, en attente ;
//                    le réglage est REMIS à faux dans un `finally`, quoi qu'il arrive.
// Relecture par l'API : l'apprenant redonne le code de B, le serveur répond 409 `enrolment_pending`.
// Chaque état est lu et capturé en grand écran (1920) et au téléphone (390), en sombre et en clair (le thème
// EXACTEMENT comme l'application : classe `dark` sur <html>, `data-theme`), sans nouvel envoi : la page est
// redimensionnée et le thème basculé sur le même état. Mêmes noms de captures avant et après. 6 envois au plus pour
// l'apprenant (seau du serveur : 10 par minute, 30 par jour).
//
// Usage : node e2e/parcours-rejoindre-une-classe.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import {
  AUTRE_CLASSE, CHEMIN, ETATS, TAILLES_856, THEMES_856, constater, constaterLaRelecture, nomDeCapture, resumer,
} from './rejoindre-une-classe.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-rejoindre-une-classe.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const ATTENTE = 15000
const MOT_DE_PASSE = process.env.E2E_MOT_DE_PASSE
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
mkdirSync(join(sortie, 'captures', 'rejoindre-une-classe'), { recursive: true })
const CLASSES = Object.freeze([
  Object.freeze({ libelle: '856 A E2E', code: 'E2E-856A' }),
  Object.freeze({ libelle: '856 B E2E', code: 'E2E-856B' }),
])
// Un code de la forme du serveur (6 caractères) qu'aucune classe du jeu ne porte : celui de la maquette.
const CODE_FAUX = '876GVX'

/** Un appel à l'API locale AVEC le jeton du compte connecté dans cette page (sessionStorage, comme le front). */
function api(page, methode, chemin, corps = null) {
  return page.evaluate(async ({ methode, url, corps }) => {
    const jeton = sessionStorage.getItem('token')
    const r = await fetch(url, {
      method: methode,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` },
      ...(corps ? { body: JSON.stringify(corps) } : {}),
    })
    let json = null
    try { json = await r.json() } catch { /* corps non JSON : seul le statut compte */ }
    return { statut: r.status, json }
  }, { methode, url: `/api${chemin}`, corps })
}

async function exiger(page, methode, chemin, corps, attendu, quoi) {
  const r = await api(page, methode, chemin, corps)
  if (r.statut !== attendu) throw new Error(`${quoi} : ${methode} ${chemin} rend HTTP ${r.statut}, ${attendu} attendu`)
  return r.json
}

const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

/** Lu dans la page : la carte, ses textes (couleur et fond opaque), ses liens et boutons, les régions, le champ. */
function lire() {
  const toile = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const enRgb = (couleur) => {
    toile.clearRect(0, 0, 1, 1)
    toile.fillStyle = 'rgba(0, 0, 0, 0)'
    toile.fillStyle = couleur
    toile.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = toile.getImageData(0, 0, 1, 1).data
    return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${Math.round((a / 255) * 1000) / 1000})`
  }
  const style = (el) => getComputedStyle(el)
  const visible = (el) => el.getClientRects().length > 0 && style(el).visibility !== 'hidden'
  const fondDe = (el) => {
    for (let x = el; x; x = x.parentElement) if (/^rgb\(/.test(enRgb(style(x).backgroundColor))) return enRgb(style(x).backgroundColor)
    return null
  }
  const propre = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim()
  const net = (t) => (t ?? '').replace(/\s+/g, ' ').trim()
  // La carte de la maquette ; à défaut (front d'avant #856), le gabarit de formulaire, pour lire ce qui s'y trouve.
  const carte = document.querySelector('[data-rejoindre-carte]') ?? document.querySelector('.form-page') ?? null
  const champ = document.querySelector('#code-inscription')
  const rect = (el) => el.getBoundingClientRect()
  const textes = carte ? [...carte.querySelectorAll('*')].filter((el) => visible(el) && propre(el))
    .map((el) => ({ texte: propre(el), couleur: enRgb(style(el).color), fond: fondDe(el) })) : []
  return {
    titre: net(carte?.querySelector('h1')?.textContent) || null,
    textes,
    texteCarte: net(carte?.innerText),
    liens: carte ? [...carte.querySelectorAll('a[href]')].filter(visible).map((a) => ({ texte: net(a.textContent), vers: new URL(a.href).pathname })) : [],
    boutons: carte ? [...carte.querySelectorAll('button')].filter(visible).map((b) => net(b.textContent)) : [],
    alerte: net(document.querySelector('#join-erreur')?.textContent),
    statut: net([...document.querySelectorAll('[role="status"]')].map((s) => s.textContent).join(' ')),
    champ: champ ? { invalide: champ.getAttribute('aria-invalid'), decritPar: champ.getAttribute('aria-describedby'), valeur: champ.value, focalise: document.activeElement === champ } : null,
    carte: carte ? { largeur: rect(carte).width, gauche: rect(carte).left, droite: rect(carte).right } : null,
    zone: carte?.parentElement ? { gauche: rect(carte.parentElement).left, droite: rect(carte.parentElement).right } : null,
    debordement: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }
}

const resultats = []
const captures = []

/** Lit et capture l'état courant aux deux tailles et dans les deux thèmes, sans nouvel envoi. */
async function releverLEtat(page, etat, libelle = '') {
  for (const taille of TAILLES_856) {
    await page.setViewportSize({ width: taille.width, height: taille.height })
    for (const theme of THEMES_856) {
      await basculer(page, theme.sombre)
      await page.waitForTimeout(400)
      const lu = await page.evaluate(lire)
      const fichier = nomDeCapture(etat, taille.nom, theme.nom)
      await page.screenshot({ path: join(sortie, 'captures', fichier), fullPage: true })
      captures.push(fichier)
      resultats.push({ etat, taille: taille.nom, theme: theme.nom, constats: constater(etat, lu, { taille: taille.nom, libelle }) })
    }
  }
  await page.setViewportSize({ width: TAILLES_856[0].width, height: TAILLES_856[0].height })
}

/** Saisit un code et envoie ; attend que l'erreur ou l'issue paraisse. */
async function envoyer(page, code) {
  await page.locator('#code-inscription').fill(code)
  await page.locator('form button[type="submit"]').click()
  await page.waitForFunction(() => {
    const t = (s) => (document.querySelector(s)?.textContent ?? '').trim()
    return t('#join-erreur') !== '' || [...document.querySelectorAll('[role="status"]')].some((s) => s.textContent.trim() !== '')
  }, null, { timeout: ATTENTE }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
}

/** « Rejoindre une autre classe » ; absent (front d'avant), la page est rouverte pour poursuivre — le constat le dit. */
async function recommencer(page) {
  const bouton = page.getByRole('button', { name: AUTRE_CLASSE })
  if (await bouton.count()) await bouton.first().click()
  else await page.goto(`${BASE}${CHEMIN}`, { waitUntil: 'domcontentloaded' })
  await page.locator('#code-inscription').waitFor({ timeout: ATTENTE })
  const lu = await page.evaluate(lire)
  return { libelle: '« Rejoindre une autre classe » rend le champ vide, focalisé', vert: Boolean(lu.champ && lu.champ.valeur === '' && lu.champ.focalise), ...(lu.champ?.focalise ? {} : { lu: 'le champ n’a pas le focus (ou le bouton manque)' }) }
}

const navigateur = await chromium.launch()
let echec = null
let relecture = null
const gestes = []
try {
  const contexteAdmin = await navigateur.newContext()
  const admin = await contexteAdmin.newPage()
  const ca = await connecter(admin, BASE, jeu.comptes.admin, MOT_DE_PASSE)
  if (!ca.connecte) throw new Error(`connexion de l’admin refusée : ${ca.alerte}`)
  const codes = []
  for (const c of CLASSES) {
    const classe = await exiger(admin, 'POST', '/classes', { ...c, effectif: 30 }, 201, `classe ${c.libelle}`)
    const emis = await exiger(admin, 'POST', `/classes/${classe.data.id}/code-inscription`, null, 201, `code de ${c.libelle}`)
    codes.push(emis.data.code_inscription)
  }

  const contexte = await navigateur.newContext({ viewport: { width: TAILLES_856[0].width, height: TAILLES_856[0].height } })
  const page = await contexte.newPage()
  const ce = await connecter(page, BASE, jeu.comptes.etudiant, MOT_DE_PASSE)
  if (!ce.connecte) throw new Error(`connexion de l’apprenant refusée : ${ce.alerte}`)
  await page.goto(`${BASE}${CHEMIN}`, { waitUntil: 'domcontentloaded' })
  await page.locator('#code-inscription').waitFor({ timeout: ATTENTE })
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  await releverLEtat(page, 'saisie')

  await envoyer(page, CODE_FAUX)
  await releverLEtat(page, 'refuse')

  await page.goto(`${BASE}${CHEMIN}`, { waitUntil: 'domcontentloaded' })
  await page.locator('#code-inscription').waitFor({ timeout: ATTENTE })
  await envoyer(page, codes[0])
  await releverLEtat(page, 'rejointe', CLASSES[0].libelle)

  gestes.push(await recommencer(page))
  await envoyer(page, codes[0])
  await releverLEtat(page, 'deja_inscrit', CLASSES[0].libelle)

  gestes.push(await recommencer(page))
  await exiger(admin, 'PUT', '/inscriptions/reglage', { a_valider: true }, 200, 'réglage « à valider »')
  try {
    await envoyer(page, codes[1])
  } finally {
    await exiger(admin, 'PUT', '/inscriptions/reglage', { a_valider: false }, 200, 'réglage remis « sans validation »')
  }
  await releverLEtat(page, 'en_attente', CLASSES[1].libelle)

  const relu = await api(page, 'POST', '/me/inscriptions', { code: codes[1] })
  relecture = constaterLaRelecture({ statut: relu.statut, reason: relu.json?.reason })
  await contexte.close()
  await contexteAdmin.close()
} catch (erreur) {
  echec = `erreur du parcours : ${String(erreur?.message ?? erreur).split('\n')[0]}`
} finally {
  await navigateur.close()
}

// Les gestes « Rejoindre une autre classe » sont jugés comme un état à part, une fois chacun.
if (gestes.length) resultats.push({ etat: 'recommencer', taille: 'grand', theme: 'sombre', constats: gestes })
const attendus = ETATS.length * TAILLES_856.length * THEMES_856.length
const lectures = resultats.filter((r) => r.etat !== 'recommencer')
const { markdown, vert } = resumer(lectures, { echec, relecture })
const gesteRouge = gestes.length !== 2 || gestes.some((g) => !g.vert)
const lignesGestes = gestes.map((g) => `- ${g.vert ? 'VERT' : 'ROUGE'} : ${g.libelle}${g.lu ? ` — lu : « ${g.lu} »` : ''}`).join('\n')
const final = `${markdown}\n#### « ${AUTRE_CLASSE} »\n${lignesGestes || '- ROUGE : aucun geste joué'}\n`
const vertFinal = vert && !gesteRouge && lectures.length === attendus
writeFileSync(join(sortie, 'rejoindre-une-classe.json'), JSON.stringify({ echec, relecture, resultats, captures }, null, 2))
writeFileSync(join(sortie, 'rejoindre-une-classe.md'), `${final}\nVerdict d’ensemble : ${vertFinal ? 'VERT' : 'ROUGE'}.\n`)
console.log(final)
process.exit(vertFinal ? 0 : 1)

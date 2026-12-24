// #880 — « Rejoindre une classe » : l'apprenant redonne le code d'une classe où son inscription attend déjà la
// validation de l'école. Au rendu (Chromium), sur le serveur E2E de la CI (jamais la prod). Les jugements sont dans
// motifs-rejoindre.mjs.
//
// Mise en place par l'API, avec le compte admin du jeu, comme #856 : une classe DÉDIÉE (« 880 E2E ») et son code, pour
// ne rien changer aux classes que les autres parcours lisent. Le réglage d'école `inscriptions_a_valider` est mis à
// vrai le temps des deux envois, et REMIS à faux dans un `finally`, quoi qu'il arrive. L'apprenant 1, par l'écran :
//   1. donne le code → 201, en attente (carte d'issue « Demande envoyée ») ;
//   2. « Rejoindre une autre classe », redonne le MÊME code → 409 `enrolment_pending` (réponse lue au réseau).
// L'état 2 est lu et capturé en grand écran (1920) et au téléphone (390), en clair et en sombre, sans nouvel envoi.
// Deux envois pour l'apprenant (seau du serveur : 10 par minute).
//
// LIMITE DÉCLARÉE : le 409 `class_archived` n'est pas joué ici. Un code d'une classe archivée ne l'ouvre plus (404) ;
// le 409 ne naît que d'un archivage concurrent de l'envoi, qu'un parcours ne sait pas produire. Il est couvert en
// unitaire (tests/unit/motifsRejoindre880.test.js), au vrai client HTTP.
//
// Usage : node e2e/parcours-motifs-rejoindre.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES_880, THEMES_880, constater, constaterLaReponse, resumer } from './motifs-rejoindre.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-motifs-rejoindre.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const CHEMIN = '/student/rejoindre'
const ATTENTE = 15000
const MOT_DE_PASSE = process.env.E2E_MOT_DE_PASSE
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const dossier = join(sortie, 'captures', 'motifs-rejoindre')
mkdirSync(dossier, { recursive: true })
const CLASSE = Object.freeze({ libelle: '880 E2E', code: 'E2E-880' })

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

/** Lu dans la page : l'erreur sous le champ, l'état du champ, la région de l'issue. */
const lire = () => ({
  alerte: document.querySelector('#join-erreur')?.textContent ?? '',
  champInvalide: document.querySelector('#code-inscription')?.getAttribute('aria-invalid') ?? null,
  statut: [...document.querySelectorAll('[role="status"]')].map((s) => s.textContent).join(' '),
})

/** Saisit un code et envoie ; rend la réponse du serveur à CET envoi (statut et motif lus au réseau). */
async function envoyer(page, code) {
  await page.locator('#code-inscription').fill(code)
  const reponse = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/me/inscriptions')
    && r.request().method() === 'POST', { timeout: ATTENTE })
    .then(async (r) => ({ statut: r.status(), reason: (await r.json().catch(() => null))?.reason ?? null }), () => ({ statut: null, reason: null }))
  await page.locator('form button[type="submit"]').click()
  const lue = await reponse
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(300)
  return lue
}

const navigateur = await chromium.launch()
let echec = null
let reponse = null
const lectures = []
try {
  const contexteAdmin = await navigateur.newContext()
  const admin = await contexteAdmin.newPage()
  const ca = await connecter(admin, BASE, jeu.comptes.admin, MOT_DE_PASSE)
  if (!ca.connecte) throw new Error(`connexion de l’admin refusée : ${ca.alerte}`)
  const classe = await exiger(admin, 'POST', '/classes', { ...CLASSE, effectif: 30 }, 201, `classe ${CLASSE.libelle}`)
  const emis = await exiger(admin, 'POST', `/classes/${classe.data.id}/code-inscription`, null, 201, `code de ${CLASSE.libelle}`)
  const code = emis.data.code_inscription

  const contexte = await navigateur.newContext({ viewport: { width: TAILLES_880[0].width, height: TAILLES_880[0].height } })
  const page = await contexte.newPage()
  const ce = await connecter(page, BASE, jeu.comptes.etudiant, MOT_DE_PASSE)
  if (!ce.connecte) throw new Error(`connexion de l’apprenant refusée : ${ce.alerte}`)
  await page.goto(`${BASE}${CHEMIN}`, { waitUntil: 'domcontentloaded' })
  await page.locator('#code-inscription').waitFor({ timeout: ATTENTE })

  await exiger(admin, 'PUT', '/inscriptions/reglage', { a_valider: true }, 200, 'réglage « à valider »')
  try {
    const premier = await envoyer(page, code)
    if (premier.statut !== 201) throw new Error(`premier envoi : HTTP ${premier.statut} (201 en attente attendu)`)
    const autre = page.getByRole('button', { name: 'Rejoindre une autre classe' })
    if (await autre.count()) await autre.first().click()
    else await page.goto(`${BASE}${CHEMIN}`, { waitUntil: 'domcontentloaded' })
    await page.locator('#code-inscription').waitFor({ timeout: ATTENTE })
    const second = await envoyer(page, code)
    reponse = constaterLaReponse(second)
  } finally {
    await exiger(admin, 'PUT', '/inscriptions/reglage', { a_valider: false }, 200, 'réglage remis « sans validation »')
  }

  for (const taille of TAILLES_880) {
    await page.setViewportSize({ width: taille.width, height: taille.height })
    for (const theme of THEMES_880) {
      await basculer(page, theme.sombre)
      await page.waitForTimeout(300)
      lectures.push({ taille: taille.nom, theme: theme.nom, constats: constater(await page.evaluate(lire)) })
      await page.screenshot({ path: join(dossier, `en-attente-redonne_${taille.nom}_${theme.nom}.png`), fullPage: true })
    }
  }
  await contexte.close()
  await contexteAdmin.close()
} catch (erreur) {
  echec = `erreur du parcours : ${String(erreur?.message ?? erreur).split('\n')[0]}`
} finally {
  await navigateur.close()
}

const { markdown, vert } = resumer(lectures, { echec, reponse })
writeFileSync(join(sortie, 'motifs-rejoindre.json'), JSON.stringify({ echec, reponse, lectures }, null, 2))
writeFileSync(join(sortie, 'motifs-rejoindre.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

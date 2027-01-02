// front#956 (lms_backend#1913, recette T56, décision du user du 01/01/2027) : « Rester connecté », sur l'écran réel.
//
// Le supradmin de l'E2E, dans un contexte de navigateur par cas (un appareil) :
// 1. connexion SANS la case : un nouvel onglet sur une page protégée retombe sur /login ; rien dans localStorage ;
// 2. connexion AVEC la case : un nouvel onglet est connecté ; localStorage garde la session, marquée ;
//    puis « Déconnexion » par le menu du compte, dans ce nouvel onglet : un troisième onglet retombe sur /login, et
//    plus rien n'est gardé, ni dans localStorage ni dans sessionStorage.
// Deux connexions, réservées dans le journal partagé (#894).
//
// Usage : node parcours-rester-connecte.mjs <sortie>
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { controlerApresDeconnexion, controlerAvecLaCase, controlerSansLaCase, resumeMarkdown } from './rester-connecte.mjs'

const [sortie] = process.argv.slice(2)
if (!sortie) { console.error('usage : parcours-rester-connecte.mjs <sortie>'); process.exit(2) }
const BASE = 'http://127.0.0.1:4173'
const PROTEGEE = '/admin/institutions' // l'accueil du supradmin (Login.vue) : une page qui exige la session
mkdirSync(join(sortie, 'captures', 'rester-connecte'), { recursive: true })

const controles = []
const noter = (controle, defaut) => controles.push({ controle, verdict: defaut ? 'ROUGE' : 'VERT', defaut: defaut || null })

/** Ce que l'appareil garde, lu dans l'onglet `page`. */
const stockage = (page) => page.evaluate(() => ({
  jetonLocal: localStorage.getItem('token'),
  marque: localStorage.getItem('rester_connecte'),
  jetonSession: sessionStorage.getItem('token'),
}))

/** Un nouvel onglet du même appareil, ouvert sur la page protégée : retombe-t-il sur /login ? */
async function nouvelOnglet(contexte, nom) {
  const onglet = await contexte.newPage()
  await onglet.goto(`${BASE}${PROTEGEE}`, { waitUntil: 'domcontentloaded' })
  await onglet.waitForURL((u) => u.pathname.startsWith('/login'), { timeout: 8000 }).catch(() => {})
  await onglet.screenshot({ path: join(sortie, 'captures', 'rester-connecte', `${nom}.png`) }).catch(() => {})
  return { onglet, surLogin: new URL(onglet.url()).pathname.startsWith('/login') }
}

async function seConnecter(page, resterConnecte) {
  const { connecte, alerte } = await connecter(page, BASE, process.env.E2E_SUPRADMIN_EMAIL, process.env.E2E_MOT_DE_PASSE, { resterConnecte })
  if (!connecte) throw new Error(`connexion du supradmin impossible : ${alerte || 'aucun message'}`)
}

async function parcourir(navigateur) {
  // 1. Sans la case.
  const sans = await navigateur.newContext({ viewport: { width: 1920, height: 1080 } })
  const pageSans = await sans.newPage()
  await seConnecter(pageSans, false)
  const ongletSans = await nouvelOnglet(sans, 'sans-la-case_nouvel-onglet')
  noter('sans la case : un nouvel onglet retombe sur la connexion, rien n’est gardé sur l’appareil',
    controlerSansLaCase({ nouvelOngletSurLogin: ongletSans.surLogin, ...(await stockage(pageSans)) }))
  await sans.close()

  // 2. Avec la case, puis la déconnexion depuis un autre onglet.
  const avec = await navigateur.newContext({ viewport: { width: 1920, height: 1080 } })
  const pageAvec = await avec.newPage()
  await seConnecter(pageAvec, true)
  const ongletAvec = await nouvelOnglet(avec, 'avec-la-case_nouvel-onglet')
  noter('avec la case : un nouvel onglet est connecté, la session est gardée sur l’appareil',
    controlerAvecLaCase({ nouvelOngletSurLogin: ongletAvec.surLogin, ...(await stockage(ongletAvec.onglet)) }))

  await ongletAvec.onglet.locator('.user-menu').first().click({ timeout: 8000 })
  await ongletAvec.onglet.locator('.dropdown-menu button', { hasText: 'Déconnexion' }).first().click({ timeout: 8000 })
  await ongletAvec.onglet.waitForURL((u) => u.pathname.startsWith('/login'), { timeout: 10000 }).catch(() => {})
  const apres = await nouvelOnglet(avec, 'apres-deconnexion_nouvel-onglet')
  noter('après « Déconnexion » : plus aucun onglet connecté, rien de gardé nulle part',
    controlerApresDeconnexion({ nouvelOngletSurLogin: apres.surLogin, ...(await stockage(apres.onglet)) }))
  await avec.close()
}

const navigateur = await chromium.launch()
await parcourir(navigateur).catch((e) => noter('parcours sans plantage', `erreur du parcours : ${String(e?.message ?? e).split('\n')[0].slice(0, 200)}`))
await navigateur.close()

writeFileSync(join(sortie, 'rester-connecte.json'), JSON.stringify({ controles }, null, 2))
writeFileSync(join(sortie, 'rester-connecte.md'), resumeMarkdown(controles))
const rouges = controles.filter((c) => c.verdict === 'ROUGE')
console.log(`#956 rester connecté : ${controles.length} contrôles, ${rouges.length} ROUGE`)
for (const r of rouges) console.log(`  ROUGE ${r.controle} : ${r.defaut}`)
process.exit(rouges.length || controles.length < 3 ? 1 : 0)

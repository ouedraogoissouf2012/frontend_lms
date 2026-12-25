// #888 — au téléphone (390 px), la barre du bas ne couvre aucun bouton de page. Chaque rôle du jeu se connecte par
// l'écran, puis lit chacune des pages de sa barre du bas (#860), et le Forum. Sur chaque page, chaque bouton visible du
// contenu est amené au BAS de sa zone de défilement (le pire cas : là où la barre pourrait le couvrir), et le parcours
// lit ce que touche son centre (`elementFromPoint`). Un bouton fixe (« Nouvelle discussion ») est lu où il est. Lecture
// seule. Une capture par page.
//
// Usage : node e2e/parcours-boutons-sous-la-barre.mjs <jeu.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { BARRE_DU_BAS_860, TELEPHONE_860 } from './barre-du-bas.mjs'
import { FORUM, constaterLaPage, constaterLeRole, resumer } from './boutons-sous-la-barre.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) {
  console.error('usage : parcours-boutons-sous-la-barre.mjs <jeu.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const EMAILS = { supradmin: process.env.E2E_SUPRADMIN_EMAIL, ...jeu.comptes }
const dossier = join(sortie, 'captures', 'boutons-sous-la-barre')
mkdirSync(dossier, { recursive: true })

/** Les pages d'un rôle : sa barre du bas, puis le Forum (le supradmin n'en a pas). */
const pagesDe = (role) => [...BARRE_DU_BAS_860[role], ...(role === 'supradmin' ? [] : [FORUM])]

/** Dans la page : chaque bouton visible du contenu, amené au bas de sa zone, et ce que touche son centre. */
function lireLesBoutons() {
  const barre = document.querySelector('nav.bottom-nav')
  const horsContenu = (el) => el.closest('nav.bottom-nav, header, .mobile-header, .mobile-sidebar, [role="dialog"], .toast-container')
  const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  const fixe = (el) => { for (let x = el; x; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') return true; return false }
  const boutons = [...document.querySelectorAll('button, a.btn, [role="button"]')]
    .filter((el) => visible(el) && !horsContenu(el) && !el.disabled).slice(0, 60)
  return {
    barre: Boolean(barre && visible(barre)),
    boutons: boutons.map((el) => {
      if (!fixe(el)) el.scrollIntoView({ block: 'end', inline: 'nearest' })
      const r = el.getBoundingClientRect()
      const x = Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth - 1)
      const y = Math.min(Math.max(r.top + r.height / 2, 0), window.innerHeight - 1)
      const touche = document.elementFromPoint(x, y)
      const nom = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60)
      return { nom, touche: !touche ? 'rien' : (touche === el || el.contains(touche)) ? 'soi' : (barre && barre.contains(touche)) ? 'barre' : 'autre' }
    }),
  }
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const role of Object.keys(BARRE_DU_BAS_860)) {
    const resultat = { role, echec: null, constats: [], pages: [] }
    const contexte = await navigateur.newContext({ viewport: { width: TELEPHONE_860.width, height: TELEPHONE_860.height }, hasTouch: true })
    try {
      if (!EMAILS[role]) throw new Error(`aucun compte ${role} dans le jeu`)
      const page = await contexte.newPage()
      const { connecte, alerte } = await connecter(page, BASE, EMAILS[role], process.env.E2E_MOT_DE_PASSE)
      if (!connecte) throw new Error(`connexion refusée : ${alerte}`)
      for (const chemin of pagesDe(role)) {
        await page.goto(`${BASE}${chemin}`, { waitUntil: 'domcontentloaded' })
        await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
        await page.waitForTimeout(400)
        const lu = await page.evaluate(lireLesBoutons)
        resultat.pages.push({ chemin, ...lu })
        resultat.constats.push(...constaterLaPage({ chemin, ...lu }))
        await page.screenshot({ path: join(dossier, `${role}_${chemin.replace(/\//g, '_').replace(/^_/, '')}.png`) })
      }
      resultat.constats.push(...constaterLeRole(resultat.pages))
    } catch (erreur) {
      resultat.echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
    } finally {
      await contexte.close()
    }
    resultats.push(resultat)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'boutons-sous-la-barre.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumer(resultats)
writeFileSync(join(sortie, 'boutons-sous-la-barre.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

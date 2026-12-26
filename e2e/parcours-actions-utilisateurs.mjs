// #873 (recette du 22/12, T60) — les actions du tableau Utilisateurs au rendu. L'admin de l'école LMS ouvre /admin/users ;
// la ligne lue est celle de l'enseignant FICTIF au nom et à l'adresse longs monté par e2e/actions-utilisateurs.php.
// - 1 280 px, menu latéral ouvert : la page et le tableau ne débordent pas ; la cellule des actions est dans le cadre
//   et son bouton est le PREMIER élément au point de son centre (rien ne le coupe ni ne le couvre) ; le nom et
//   l'adresse ne débordent pas de leur cellule. Au clavier : le bouton du menu (`aria-haspopup="menu"`) a pour nom
//   accessible un texte qui contient le nom du compte ; Entrée ouvre le menu (`role="menu"`) et y porte le focus ;
//   Échap le ferme et rend le focus au bouton.
// - 390 px : le menu de la ligne du compte, puis celui de la DERNIÈRE ligne, tient dans la fenêtre ; « Voir le compte »
//   ouvre la fiche de CE compte (son nom en titre, son adresse).
// Captures clair/sombre, mêmes noms avant/après : `captures/actions-utilisateurs/<étape>_<taille>_<thème>.png`.
//
// Avant #873, il n'y a pas de menu de ligne : le parcours le CONSTATE (rouge) et capture la page telle quelle.
//
// Usage : node e2e/parcours-actions-utilisateurs.mjs <jeu.json> <actions-utilisateurs-prepare.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { constater } from './page-utilisateurs.mjs'
import { TAILLES_873, boiteDansLaFenetre, boiteDansLeCadre, constatsActions, resumeActions } from './actions-utilisateurs.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-actions-utilisateurs.mjs <jeu.json> <actions-utilisateurs-prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const compte = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'actions-utilisateurs')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const DECLENCHEUR = '[aria-haspopup="menu"]'
const MENU = '[role="menu"]'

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

/** Le menu latéral ouvert (pas `.collapsed`) ; replié, un clic sur son en-tête l'ouvre, comme l'utilisateur. */
async function ouvrirLeMenuLateral(page) {
  const lateral = page.locator('aside.modern-sidebar').first()
  if (await lateral.evaluate((el) => el.classList.contains('collapsed')).catch(() => false)) {
    await lateral.locator('.sidebar-header').click().catch(() => {})
    await page.waitForTimeout(400)
  }
  return lateral.evaluate((el) => !el.classList.contains('collapsed') && el.getBoundingClientRect().width >= 200).catch(() => false)
}

/** La ligne du compte : dans la liste entière, sinon par la recherche de la page (son adresse). */
async function ligneDuCompte(page) {
  const ligne = page.locator('tr.user-row', { hasText: compte.courriel }).first()
  if (await ligne.isVisible().catch(() => false)) return ligne
  await page.getByPlaceholder(/Rechercher par nom/).fill(compte.courriel).catch(() => {})
  await ligne.waitFor({ timeout: ATTENTE }).catch(() => {})
  return ligne
}

/** Le tableau à 1 280 px : débordements, la cellule des actions dans le cadre et non couverte, nom et adresse entiers. */
async function mesurerLeTableau(page, ligne) {
  const debord = await page.evaluate(() => {
    const t = document.querySelector('.users-table')
    return {
      debordePage: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      debordeTableau: t ? t.getBoundingClientRect().width > t.parentElement.clientWidth + 1 : null,
    }
  })
  const [cellule, cadre] = await Promise.all([
    ligne.locator('td').last().boundingBox().catch(() => null),
    page.locator('.users-table-wrapper').boundingBox().catch(() => null),
  ])
  const auCentre = await ligne.locator('td').last().evaluate((td) => {
    const cible = td.querySelector('button, a')
    if (!cible) return false
    const b = cible.getBoundingClientRect()
    const vu = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
    return Boolean(vu) && (vu === cible || cible.contains(vu))
  }).catch(() => false)
  const nomEtAdresseEntiers = await ligne.evaluate((tr) => [tr.querySelector('.user-name'), tr.querySelector('.user-email')]
    .every((el) => Boolean(el) && el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right
      <= tr.closest('.users-table-wrapper').getBoundingClientRect().right + 0.5)).catch(() => false)
  return { ...debord, actionsVisibles: boiteDansLeCadre(cellule, cadre) && auCentre, nomEtAdresseEntiers }
}

/** Au clavier : le nom du bouton, Entrée (ouvre, focus dans le menu), Échap (ferme, focus rendu au bouton). */
async function essayerAuClavier(page, ligne) {
  const bouton = ligne.locator(DECLENCHEUR).first()
  if (!(await bouton.count())) return { boutonNommeLeCompte: false, ouvreEtFocus: false, echapFerme: false, focusRevenu: false }
  const nom = await ligne.getByRole('button', { name: compte.nom }).count().catch(() => 0)
  await bouton.focus()
  await page.keyboard.press('Enter')
  const menu = page.locator(MENU)
  await menu.first().waitFor({ state: 'visible', timeout: 3000 }).catch(() => {})
  const ouvreEtFocus = (await menu.first().isVisible().catch(() => false))
    && (await page.evaluate(() => document.activeElement?.getAttribute('role') === 'menuitem'))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  return {
    boutonNommeLeCompte: nom > 0,
    ouvreEtFocus,
    echapFerme: (await menu.count()) === 0 || !(await menu.first().isVisible().catch(() => false)),
    focusRevenu: await bouton.evaluate((b) => document.activeElement === b).catch(() => false),
  }
}

/** Ouvre le menu d'une ligne (clic) et rend la boîte du menu, ou `null`. */
async function ouvrirLeMenu(page, ligne) {
  const bouton = ligne.locator(DECLENCHEUR).first()
  if (!(await bouton.count())) return null
  await bouton.scrollIntoViewIfNeeded().catch(() => {})
  await bouton.click()
  const menu = page.locator(MENU).first()
  await menu.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {})
  return menu.boundingBox().catch(() => null)
}

async function mesurerLeMenuAuTelephone(page, ligne, taille) {
  const derniere = page.locator('tr.user-row').last()
  const boiteDerniere = await ouvrirLeMenu(page, derniere)
  await page.keyboard.press('Escape')
  const boite = await ouvrirLeMenu(page, ligne)
  await capturer(page, 'menu-ouvert', taille)
  let ficheDuBonCompte = false
  if (boite) {
    await page.getByRole('menuitem', { name: 'Voir le compte' }).click()
    const fiche = page.getByRole('dialog').filter({ has: page.locator('.modal-title', { hasText: compte.nom }) })
    await fiche.first().waitFor({ timeout: ATTENTE }).catch(() => {})
    ficheDuBonCompte = (await fiche.count()) === 1
      && (await fiche.getByText(compte.courriel, { exact: true }).first().isVisible().catch(() => false))
    await capturer(page, 'fiche', taille)
  }
  return {
    dansLEcran: boiteDansLaFenetre(boite, taille),
    derniereDansLEcran: boiteDansLaFenetre(boiteDerniere, taille),
    ficheDuBonCompte,
  }
}

async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const constats = constatsActions(taille.nom)
  const lectures = {}
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return { echec: `connexion refusée : ${alerte}`, constats: constater(constats, lectures) }
    await page.goto(`${BASE}/admin/users`, { waitUntil: 'domcontentloaded' })
    await page.locator('tr.user-row, .empty-state').first().waitFor({ timeout: ATTENTE }).catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    const menuLateralOuvert = taille.nom === 'grand' ? await ouvrirLeMenuLateral(page) : null
    const ligne = await ligneDuCompte(page)
    if (!(await ligne.isVisible().catch(() => false))) {
      return { echec: `la ligne de ${compte.courriel} est introuvable`, constats: constater(constats, lectures) }
    }
    await ligne.scrollIntoViewIfNeeded().catch(() => {})
    lectures.table = { menuLateralOuvert, ...(await mesurerLeTableau(page, ligne)) }
    await capturer(page, 'tableau', taille)
    lectures.clavier = await essayerAuClavier(page, ligne)
    if (taille.nom === 'grand') {
      await ouvrirLeMenu(page, ligne)
      await capturer(page, 'menu-ouvert', taille)
    } else {
      lectures.menu = await mesurerLeMenuAuTelephone(page, ligne, taille)
    }
    return { echec: null, constats: constater(constats, lectures) }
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
  for (const taille of TAILLES_873) {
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

writeFileSync(join(sortie, 'actions-utilisateurs.json'), JSON.stringify({ compte, resultats }, null, 2))
const { markdown, vert } = resumeActions(resultats)
writeFileSync(join(sortie, 'actions-utilisateurs.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

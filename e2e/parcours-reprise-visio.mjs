// #814 (écran de lms_backend#1888) — la carte « Mes séances » d'une visio terminée : « Reprendre la visio » tant que
// les présences ne sont pas arrêtées ; arrêtées, la mention à la place du bouton ; et le 409 `visio_consignee` lu SOUS
// le bouton de la séance. Captures en clair et en sombre, grand écran et téléphone, sous les mêmes noms avant/après
// (`captures/reprise/<étape>_<taille>_<thème>.png`).
//
// Le 409 se joue comme en vrai : un écran chargé AVANT l'arrêt des présences propose encore « Reprendre » ; le clic
// part au VRAI serveur, qui refuse. Pour figer ce moment, la réponse de la liste (et elle seule) est réécrite au vol :
// seule la séance arrêtée, présentée comme non arrêtée (`ecranChargeAvantLArret`). La réponse de start-visio n'est
// jamais touchée. La séance « reprise », elle, n'est jamais cliquée : elle ouvrirait une vraie visio.
//
// Entrées : le jeu monté par e2e/ecole-lms.ps1, les séances montées par e2e/reprise-visio.php, le dossier de sortie.
// Sorties : reprise-visio.json, reprise-visio.md, captures. Code de sortie 1 dès qu'un constat attendu manque.
//
// Usage : node e2e/parcours-reprise-visio.mjs <jeu.json> <reprise-visio-seances.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { CONSTATS_REPRISE, apparence, constater, ecranChargeAvantLArret, largeur, resumeReprise } from './reprise-visio.mjs'

const [fichierJeu, fichierSeances, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierSeances || !sortie) {
  console.error('usage : parcours-reprise-visio.mjs <jeu.json> <reprise-visio-seances.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seances = JSON.parse(readFileSync(fichierSeances, 'utf8'))
const dossier = join(sortie, 'captures', 'reprise')
mkdirSync(dossier, { recursive: true })
const LISTE = /\/lms\/seances\/my-teaching(\?|$)/

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturerLesDeuxThemes(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

/** Une page connectée (enseignant 1), à la taille, sur « Mes séances » ; null + raison si la connexion échoue. */
async function ouvrirMesSeances(navigateur, taille, { avantLArret = false } = {}) {
  // Un contexte neuf par vue : le cache local de la liste (`teacher_seances`) ne passe pas de l'une à l'autre.
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  if (avantLArret) {
    await page.route((url) => LISTE.test(url.pathname + url.search), async (route) => {
      const reponse = await route.fetch()
      await route.fulfill({ response: reponse, json: ecranChargeAvantLArret(await reponse.json(), seances.arretee.id) })
    })
  }
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.enseignant, process.env.E2E_MOT_DE_PASSE)
  if (!connecte) return { contexte, page, echec: `connexion refusée : ${alerte}` }
  await page.goto(`${BASE}/teacher/seances`, { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  await page.locator('.seance-card').first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {})
  return { contexte, page, echec: null }
}

/** Un échec se montre : l'écran tel que le parcours l'a laissé (jamais un verdict). */
async function montrerLEchec(page, etape, taille, raison) {
  await page.screenshot({ path: join(dossier, `echec_${etape}_${taille.nom}.png`), fullPage: true }).catch(() => {})
  return { echec: raison }
}

/** La carte d'une séance montée, désignée par sa plage horaire (« HH:MM - HH:MM »), amenée dans la vue. */
async function carte(page, seance) {
  const c = page.locator('.seance-card', { hasText: seance.plage }).first()
  const vue = await c.waitFor({ state: 'visible', timeout: 10000 }).then(() => true, () => false)
  if (!vue) return null
  await c.scrollIntoViewIfNeeded().catch(() => {})
  await page.waitForTimeout(300)
  return c
}

/** Les deux cartes telles que le serveur les sert : reprise, puis présences arrêtées. */
async function lireLesCartes(navigateur, taille) {
  const { contexte, page, echec } = await ouvrirMesSeances(navigateur, taille)
  try {
    if (echec) return { echec }
    const lectures = {}
    for (const [cle, etape] of [['reprise', 'reprendre'], ['arretee', 'arretees']]) {
      const c = await carte(page, seances[cle])
      if (!c) return montrerLEchec(page, etape, taille, `carte ${cle} (${seances[cle].plage}) introuvable sur /teacher/seances`)
      await capturerLesDeuxThemes(page, etape, taille)
      lectures[cle] = await c.innerText()
    }
    const reprendre = (await carte(page, seances.reprise))?.getByRole('button', { name: 'Reprendre la visio' })
    lectures.apparence = apparence(await reprendre?.evaluate((b) => getComputedStyle(b).backgroundColor).catch(() => null))
    return { echec: null, lectures }
  } finally {
    await contexte.close()
  }
}

/** L'écran chargé avant l'arrêt : « Reprendre la visio » cliqué, le vrai 409 lu sous le bouton. */
async function lireLeRefus(navigateur, taille) {
  const { contexte, page, echec } = await ouvrirMesSeances(navigateur, taille, { avantLArret: true })
  try {
    if (echec) return { echec }
    const c = await carte(page, seances.arretee)
    if (!c) return montrerLEchec(page, 'refus', taille, `carte arrêtée (${seances.arretee.plage}) introuvable sur l’écran chargé avant l’arrêt`)
    const bouton = c.getByRole('button', { name: 'Reprendre la visio' })
    if (await bouton.count() === 0) {
      await capturerLesDeuxThemes(page, 'refus', taille)
      return { echec: null, lectures: { refus: '', largeur: '', bandeau: '' } }
    }
    const depart = page.waitForResponse((r) => r.url().includes(`/seances/${seances.arretee.id}/start-visio`), { timeout: 15000 }).catch(() => null)
    await bouton.click({ timeout: 5000 })
    const reponse = await depart
    await page.waitForTimeout(800)
    const statut = reponse ? reponse.status() : 'aucune réponse'
    await c.scrollIntoViewIfNeeded().catch(() => {})
    await capturerLesDeuxThemes(page, 'refus', taille)
    const refus = (await c.locator('[role="alert"]').allInnerTexts().catch(() => [])).join(' ')
    const mesure = (l) => l.first().evaluate((e) => e.getBoundingClientRect().width).catch(() => 0)
    const largeurs = largeur(await mesure(bouton), await mesure(c.locator('[role="alert"]')))
    const bandeau = (await page.locator('.error-state, .toast, [class*="toast"]').allInnerTexts().catch(() => [])).join(' ')
    return { echec: statut === 409 ? null : `start-visio a répondu ${statut}, 409 attendu`, lectures: { refus, largeur: largeurs, bandeau } }
  } finally {
    await contexte.close()
  }
}

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    const resultat = { taille: taille.nom, echec: null, constats: [] }
    try {
      const cartes = await lireLesCartes(navigateur, taille)
      const refus = cartes.echec ? { echec: null, lectures: {} } : await lireLeRefus(navigateur, taille)
      resultat.echec = cartes.echec ?? refus.echec
      resultat.constats = constater({ ...(cartes.lectures ?? {}), ...(refus.lectures ?? {}) })
    } catch (erreur) {
      resultat.echec = `erreur du parcours : ${String(erreur?.message ?? erreur).split('\n')[0]}`
    }
    resultats.push(resultat)
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'reprise-visio.json'), JSON.stringify({ seances, attendus: CONSTATS_REPRISE, resultats }, null, 2))
const { markdown, vert } = resumeReprise(resultats)
writeFileSync(join(sortie, 'reprise-visio.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

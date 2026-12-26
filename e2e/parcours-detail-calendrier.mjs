// #877 — la fenêtre de détail d'une séance ouverte depuis un calendrier, à l'écran. Le jeu (e2e/detail-calendrier.php)
// monte une séance dans 2 h, copie de la séance modèle (classe, matière, enseignant). Deux calendriers, deux fenêtres :
// - l'admin, tableau de bord : « Charger le calendrier », un clic sur la séance du jour du jeu → CalendarEventModal ;
// - le coordinateur, /coordinateur/seances, vue « Calendrier » : un clic sur la séance → EventDetailModal
//   (useEventDetail, qui lit `extendedProps.data`).
// Les événements sont visés par les crochets stables du projet (FullCalendar 7 hache ses classes `.fc-*`).
// Chaque fenêtre est lue (libellé → valeur) : la classe, la matière et l'enseignant doivent y être, et ne pas valoir
// « … non précisé(e) ». Captures `captures/detail-calendrier/{admin,coordinateur}_{clair,sombre}.png`.
//
// Usage : node e2e/parcours-detail-calendrier.mjs <jeu.json> <detail-calendrier-prepare.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-detail-calendrier.mjs <jeu.json> <detail-calendrier-prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const seance = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'detail-calendrier')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 20000
const ABSENTES = ['Classe non précisée', 'Matière non précisée', 'Enseignant non précisé', 'Non précisé']
const CHAMPS = ['Classe', 'Matière', 'Enseignant']

const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturer(page, nom) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${nom}_${theme}.png`) })
  }
  await basculer(page, false)
}

/** La fenêtre ouverte, lue libellé → valeur (`.detail-label` suivi de `.detail-value`). */
const lireLaFenetre = (page) => page.getByRole('dialog').last().evaluate((d) => Object.fromEntries(
  [...d.querySelectorAll('.detail-label')].map((l) => [l.textContent.trim(), l.nextElementSibling?.textContent.trim() ?? ''])))

/**
 * La séance du jeu : FullCalendar 7 hache ses classes `.fc-*` et ne pose pas ses événements DANS la case du jour ;
 * les crochets stables sont ceux du projet (#628) : `event-seance` (option `eventClass`) et `lms-jour-aujourdhui`
 * (`dayCellClass`). L'événement visé est, dans la COLONNE du jour (centre entre les bords de la case), le plus haut
 * sous le haut de la case : le premier de la semaine en cours (3e mesure : la boîte de la case ne couvre pas ses
 * événements). La séance du jeu n'est pas aujourd'hui (passage de minuit) : le premier `event-seance` du mois.
 */
async function trouverLaSeance(page, vueDuJour) {
  // 4e mesure : en vue Mois, la case du jour de l'admin ne montre que « +29 en plus » ; en vue Jour, toutes ses
  // séances sont des barres visibles.
  if (vueDuJour) return page.locator('.event-seance:visible').first()
  const aujourdhui = await page.evaluate(() => new Date().toLocaleDateString('en-CA'))
  const evenements = page.locator('.event-seance')
  await evenements.first().waitFor({ timeout: ATTENTE }).catch(() => {})
  if (seance.date !== aujourdhui) return evenements.first()
  const jour = page.locator('.lms-jour-aujourdhui').first()
  await jour.scrollIntoViewIfNeeded().catch(() => {})
  const c = await jour.boundingBox().catch(() => null)
  let choisi = null
  for (let i = 0; c && i < await evenements.count(); i += 1) {
    const b = await evenements.nth(i).boundingBox().catch(() => null)
    const [x, y] = b ? [b.x + b.width / 2, b.y + b.height / 2] : [-1, -1]
    if (x >= c.x && x <= c.x + c.width && y >= c.y && (!choisi || y < choisi.y)) choisi = { i, y }
  }
  return choisi ? evenements.nth(choisi.i) : null
}

async function ouvrirLaSeance(page, nom) {
  const evenement = await trouverLaSeance(page, nom === 'admin')
  if (!evenement || !(await evenement.isVisible().catch(() => false))) {
    const compte = await page.evaluate(() => ['.event-seance', '.event-item', '.lms-jour-aujourdhui']
      .map((s) => `${s} : ${document.querySelectorAll(s).length}`).join(', '))
    await capturer(page, `${nom}-sans-seance`)
    return { echec: `aucune séance dans la case du jour (${compte}), séance du jeu le ${seance.date}` }
  }
  await evenement.click()
  await page.getByRole('dialog').last().waitFor({ timeout: ATTENTE }).catch(() => {})
  const lu = await lireLaFenetre(page).catch(() => ({}))
  await capturer(page, nom)
  return { lu }
}

async function parcourir(navigateur, qui) {
  const contexte = await navigateur.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await contexte.newPage()
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes[qui], process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return { echec: `connexion refusée : ${alerte}` }
    if (qui === 'admin') {
      await page.locator('.calendar-load').first().waitFor({ timeout: ATTENTE }).catch(() => {})
      await page.locator('.calendar-load').first().click().catch(() => {})
      await page.getByRole('button', { name: 'Jour', exact: true }).click({ timeout: ATTENTE }).catch(() => {})
    } else {
      await page.goto(`${BASE}/coordinateur/seances`, { waitUntil: 'domcontentloaded' })
      // Le glyphe Font Awesome (`::before`) entre dans le nom accessible : la bascule est visée par son texte.
      await page.locator('.view-toggle .toggle-btn', { hasText: 'Calendrier' }).click({ timeout: ATTENTE }).catch(() => {})
    }
    await page.locator('.event-seance').first().waitFor({ timeout: ATTENTE }).catch(() => {})
    return await ouvrirLaSeance(page, qui)
  } catch (erreur) {
    await page.screenshot({ path: join(dossier, `erreur_${qui}.png`), fullPage: true }).catch(() => {})
    return { echec: `erreur du parcours : ${String(erreur?.message ?? erreur).split('\n').slice(0, 6).join(' | ').slice(0, 800)}` }
  } finally {
    await contexte.close()
  }
}

/** Un champ est dit si son libellé est dans la fenêtre et que sa valeur n'est ni vide ni « … non précisé(e) ». */
const dit = (lu, champ) => typeof lu?.[champ] === 'string' && lu[champ] !== '' && !ABSENTES.includes(lu[champ])

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const qui of ['admin', 'coordinateur']) resultats.push({ qui, ...(await parcourir(navigateur, qui)) })
} finally {
  await navigateur.close()
}

const lignes = ['### La fenêtre de détail d’une séance depuis un calendrier (#877)', '', `Séance du jeu : ${seance.date}, ${seance.plage}.`, '']
let vert = resultats.length === 2
for (const r of resultats) {
  lignes.push(`#### ${r.qui}`)
  if (r.echec) {
    vert = false
    lignes.push(`- ROUGE : ${r.echec}`)
  } else {
    for (const champ of CHAMPS) {
      const ok = dit(r.lu, champ)
      if (!ok) vert = false
      lignes.push(`- ${ok ? 'VERT' : 'ROUGE'} : ${champ} dit — lu : « ${r.lu?.[champ] ?? '(libellé absent)'} »`)
    }
    lignes.push(`- lu en entier : ${JSON.stringify(r.lu)}`)
  }
  lignes.push('')
}
lignes.push(`Captures : \`captures/detail-calendrier/{admin,coordinateur}_{clair,sombre}.png\`. Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
const markdown = `${lignes.join('\n')}\n`
writeFileSync(join(sortie, 'detail-calendrier.json'), JSON.stringify({ seance, resultats }, null, 2))
writeFileSync(join(sortie, 'detail-calendrier.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

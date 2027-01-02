// #783, #784, #817, #785 — parcours « créer une formation, puis une période », par l'écran, au rendu. Remarques n° 5 et 6 du
// test du 12/12 : la réussite ne se voyait pas, les champs ne s'expliquaient pas, des dates désordonnées partaient et
// revenaient en 422. Le parcours mesure, avant comme après : où se dit la réussite (écart au bouton, en px), si la
// formation se voit, si des dates désordonnées partent (clic SONDÉ), la bordure d'erreur (getComputedStyle, clair et
// sombre), et la période créée en tête de liste. Captures en clair et sombre, grand écran et téléphone, mêmes noms
// avant et après. L'écran d'avant (« Créer le programme ») est reconnu : l'AVANT se mesure avec le même outil.
// #867-b : les deux formulaires s'ouvrent en FENÊTRE, et la réussite se dit sur la page, près du bouton qui a ouvert
// la fenêtre (la fenêtre, et son bouton « Créer … », ont disparu). Les deux écrans sont reconnus (ouvrirLaCreation).
//
// Usage : node e2e/parcours-sessions-creation.mjs <jeu.json> <dossier de sortie>   (mot de passe : E2E_MOT_DE_PASSE)
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { ouvrirLaCreation } from './gestes-sessions.mjs'
import { CHARGEURS, STABILISATION_MS, THEMES, controlerLaCapture } from './demandes.mjs'
import {
  DATES_DESORDONNEES, DEBUT_DANS_L_ORDRE, TARIF,
  controlerLaBordure, controlerLaListeDesFormations, controlerLaPeriodeCreee, controlerLaReussite, controlerLesDatesBloquees,
  controlerLAideDesActions, controlerLaConfirmationDeCloture, controlerLaPastille, controlerLEtatDuBrouillon,
  controlerLesDatesDeLaCarte, nomDeCapture, resumeMarkdown,
} from './sessions-creation.mjs'

const [fichierJeu, sortie] = process.argv.slice(2)
if (!fichierJeu || !sortie) { console.error('usage : parcours-sessions-creation.mjs <jeu.json> <sortie>'); process.exit(2) }
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
mkdirSync(join(sortie, 'captures', 'sessions'), { recursive: true })

const controles = []
const captures = []
const prisesSousChargeur = []
const mesures = {}
const noter = (controle, defaut) => controles.push({ controle, verdict: defaut ? 'ROUGE' : 'VERT', defaut: defaut || null })
const lire = (locator) => locator.first().innerText({ timeout: 2000 }).catch(() => '')
const bouton = (racine, nom) => racine.getByRole('button', { name: nom }).first()

async function poserLeTheme(page, valeur) {
  await page.evaluate((v) => {
    document.documentElement.setAttribute('data-theme', v)
    document.documentElement.classList.toggle('dark', v === 'dark')
  }, valeur)
}

async function attendreSansChargeur(page) {
  for (const selecteur of CHARGEURS) await page.locator(selecteur).first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(STABILISATION_MS)
}

/** Les captures d'un état, à chaque taille et dans chaque thème ; `cible` est amenée à l'écran à chaque taille. */
async function capturer(page, etat, cible = null) {
  for (const taille of TAILLES) {
    await page.setViewportSize({ width: taille.width, height: taille.height })
    if (cible) await cible.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {})
    for (const theme of THEMES) {
      await poserLeTheme(page, theme.valeur)
      await attendreSansChargeur(page)
      const nom = nomDeCapture(etat, theme.nom, taille.nom)
      const visibles = []
      for (const s of CHARGEURS) if (await page.locator(s).first().isVisible().catch(() => false)) visibles.push(s)
      const defaut = controlerLaCapture(nom, visibles)
      await page.screenshot({ path: join(sortie, 'captures', nom), fullPage: true })
      captures.push(nom)
      if (defaut) prisesSousChargeur.push(defaut)
    }
  }
  await page.setViewportSize({ width: TAILLES[0].width, height: TAILLES[0].height })
  await poserLeTheme(page, 'light')
}

/** Le message de réussite le plus proche du bouton (une région status non vide), et son écart vertical au bouton. */
async function reussiteProche(page, boutonClique, motif) {
  const boite = await boutonClique.boundingBox().catch(() => null)
  const regions = page.locator('[role="status"]').filter({ hasText: motif })
  await regions.first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
  let meilleur = { message: '', ecart: null }
  for (const region of await regions.all()) {
    const zone = await region.boundingBox().catch(() => null)
    if (!zone || !boite) continue
    const ecart = Math.round(zone.y - boite.y)
    if (meilleur.ecart === null || Math.abs(ecart) < Math.abs(meilleur.ecart)) meilleur = { message: (await region.innerText()).trim(), ecart }
  }
  return meilleur
}

/** La couleur que --error-text donne, et la bordure calculée de la saisie, dans le thème courant. */
async function lireBordure(page, selecteur) {
  return page.evaluate((sel) => {
    const champ = document.querySelector(sel)
    const temoin = document.createElement('span')
    temoin.style.color = 'var(--error-text)'
    document.body.appendChild(temoin)
    const attendue = getComputedStyle(temoin).color
    temoin.remove()
    return { bordure: champ ? getComputedStyle(champ).borderTopColor : '', attendue, invalide: champ?.getAttribute('aria-invalid') === 'true' }
  }, selecteur)
}

async function parcourir(page) {
  const { connecte, alerte } = await connecter(page, BASE, jeu.comptes?.admin, process.env.E2E_MOT_DE_PASSE)
  if (!connecte) throw new Error(`connexion de l'admin impossible : ${alerte || 'aucun message'}`)
  await page.setViewportSize({ width: TAILLES[0].width, height: TAILLES[0].height })
  await page.goto(`${BASE}/admin/training-sessions`, { waitUntil: 'domcontentloaded' })
  await page.locator('#titre').or(bouton(page, 'Nouvelle formation')).first().waitFor({ state: 'visible', timeout: 15000 })
  await attendreSansChargeur(page)

  // 1. La formation (#783). L'écran d'avant disait « Créer le programme ». #867-b : dans sa fenêtre.
  const titre = `Formation E2E ${Date.now()}`
  const ouvreurFormation = await ouvrirLaCreation(page, 'Nouvelle formation', '#titre')
  await page.fill('#titre', titre)
  const creerFormation = bouton(page, /^\s*Créer (la formation|le programme)\s*$/)
  const reponseFormation = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/programs'), { timeout: 15000 }).catch(() => null)
  await creerFormation.click()
  await reponseFormation
  const formation = await reussiteProche(page, ouvreurFormation ?? creerFormation, /créé/)
  mesures['écart bouton → message, formation (px)'] = formation.ecart ?? 'aucun message'
  noter('la réussite de la formation est dite près du bouton, nommée, avec l’étape suivante', controlerLaReussite({ ...formation, nom: titre }))
  await page.locator('li.formation', { hasText: titre }).first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {})
  noter('la formation créée figure dans « Formations de l’école », marquée « Nouvelle »',
    controlerLaListeDesFormations({ lignes: await page.locator('li.formation').allInnerTexts().catch(() => []), titre }))
  await capturer(page, 'formation_creee', creerFormation)
  // #867-b : « Créer une session pour cette formation » ouvre la fenêtre « Nouvelle session » sur elle.
  const ouvreurSession = await ouvrirLaCreation(page, 'Créer une session pour cette formation', 'select#program_id')
  const choisie = await page.locator('select#program_id option:checked').innerText().catch(() => '')
  noter('la section 2 est présélectionnée sur la nouvelle formation', choisie.includes(titre) ? null : `formation choisie : « ${choisie} »`)

  // 2. Des dates désordonnées (#784, R1) : le clic est SONDÉ, puis les POST comptés.
  await page.fill('#libelle', 'Année E2E 2026-2027')
  for (const [id, valeur] of Object.entries(DATES_DESORDONNEES)) await page.fill(`#${id}`, valeur)
  const envois = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/training-sessions')) envois.push(r.url()) })
  const creerPeriode = bouton(page, /^\s*Créer la période\s*$/)
  await creerPeriode.evaluate((b) => b.addEventListener('click', () => { b.dataset.clicRecu = 'oui' }, { once: true })).catch(() => {})
  const inactif = (await creerPeriode.getAttribute('aria-disabled')) === 'true'
  await creerPeriode.click({ force: true, timeout: 5000 })
  await page.waitForTimeout(1500)
  noter('des dates désordonnées ne partent pas ; le défaut est dit sous « Début »', controlerLesDatesBloquees({
    atteint: (await creerPeriode.getAttribute('data-clic-recu').catch(() => null)) === 'oui',
    inactif,
    appels: envois.length,
    defaut: await lire(page.locator('#starts_on-erreur')),
  }))
  const lectures = []
  for (const theme of THEMES) {
    await poserLeTheme(page, theme.valeur)
    await page.waitForTimeout(200)
    lectures.push({ theme: theme.nom, ...(await lireBordure(page, '#starts_on')) })
  }
  await poserLeTheme(page, 'light')
  mesures['bordure de « Début » en erreur'] = lectures.map((l) => `${l.theme} ${l.bordure} (jeton ${l.attendue})`).join(' ; ')
  noter('#817 : la saisie fautive a une bordure au jeton --error-text, en clair et en sombre', controlerLaBordure(lectures))
  await capturer(page, 'dates_desordonnees', page.locator('#starts_on'))

  // 3. Dans l'ordre, avec un tarif : la période se crée, se voit en tête, marquée, avec son tarif (#784, R3).
  await page.fill('#starts_on', DEBUT_DANS_L_ORDRE)
  await page.fill('#tarif', TARIF)
  const reponsePeriode = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/training-sessions'), { timeout: 15000 }).catch(() => null)
  await creerPeriode.click({ timeout: 5000 })
  const rendue = await (await reponsePeriode)?.json().catch(() => null)
  const periode = await reussiteProche(page, ouvreurSession ? bouton(page, 'Nouvelle session') : creerPeriode, /créé/)
  mesures['écart bouton → message, période (px)'] = periode.ecart ?? 'aucun message'
  noter('la réussite de la période est dite près du bouton, nommée, avec l’étape suivante', controlerLaReussite({ ...periode, nom: 'Année E2E 2026-2027' }))
  await page.waitForTimeout(800)
  const carte = page.locator('article.period-card').first()
  const premiere = await carte.count() ? {
    id: await carte.getAttribute('data-periode-id'),
    nouvelle: await carte.locator('.period-nouvelle').count() > 0,
    tarif: await lire(carte.locator('.period-tarif')),
  } : null
  noter('la période créée est en tête de la liste, « Nouvelle », avec son tarif', controlerLaPeriodeCreee({ idCree: rendue?.data?.id, premiere }))
  await capturer(page, 'periode_creee', creerPeriode)
  const voir = bouton(page, /^\s*Voir la (?:période|session)\s*$/)
  if (await voir.count()) {
    await voir.click({ timeout: 5000 })
    await page.waitForTimeout(500)
    const focus = await page.evaluate(() => document.activeElement?.getAttribute('data-periode-id') ?? '')
    noter('« Voir la période » porte le focus sur la carte créée', focus === String(rendue?.data?.id) ? null : `focus sur « ${focus} »`)
    await capturer(page, 'periode_vue', carte)
  } else {
    noter('« Voir la période » porte le focus sur la carte créée', 'aucun bouton « Voir la période »')
  }
  await lireLaCarte(page, 'Année E2E 2026-2027')
}

/**
 * #785 (remarque n° 7) : la carte de la période créée (brouillon), puis publiée et désignée en cours — dates libellées,
 * état sans contradiction, aide des actions, pastille « Période en cours », confirmation de Clôturer (refusée).
 */
async function lireLaCarte(page, libelle) {
  const carte = () => page.locator('article.period-card').filter({ has: page.getByRole('heading', { name: libelle, exact: true }) }).first()
  const texte = await carte().innerText().catch(() => '')
  noter('#785 : les dates de la carte sont libellées et lisibles', controlerLesDatesDeLaCarte(texte))
  noter('#785 : un brouillon dit « pas encore publiée », sans phase', controlerLEtatDuBrouillon(texte))
  const lectures = []
  for (const b of await carte().locator('button.transition-btn').all()) {
    const ids = ((await b.getAttribute('aria-describedby')) ?? '').split(' ').filter(Boolean)
    const aides = []
    for (const id of ids) aides.push(await lire(page.locator(`[id="${id}"]`)))
    lectures.push({ bouton: (await b.innerText()).trim(), aide: aides.filter(Boolean).join(' ') })
  }
  noter('#785 : chaque action de la carte dit ce qu’elle fait', controlerLAideDesActions(lectures))
  await capturer(page, 'carte_brouillon', carte())

  // Publier, puis désigner la période en cours : la pastille et Clôturer deviennent mesurables.
  await bouton(carte(), /^\s*Publier\s*$/).click({ timeout: 5000 }).catch(() => {})
  await bouton(carte(), /^\s*Définir comme période en cours\s*$/).waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
  await bouton(carte(), /^\s*Définir comme période en cours\s*$/).click({ timeout: 5000 }).catch(() => {})
  const pastille = carte().locator('.period-en-cours')
  await pastille.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
  noter('#785 : « Période en cours » est une pastille d’état, pas un bouton', controlerLaPastille({
    texte: (await lire(pastille)).trim() || null,
    ...(await carte().evaluate((c) => {
      const p = c.querySelector('.period-en-cours')
      const b = c.querySelector('button.transition-btn, button.geste-btn')
      return {
        rayon: p ? getComputedStyle(p).borderTopLeftRadius : '',
        bordure: p ? getComputedStyle(p).borderTopColor : '',
        bordureDesBoutons: b ? getComputedStyle(b).borderTopColor : '',
      }
    }).catch(() => ({}))),
  }))

  const clotures = []
  page.on('request', (r) => { if (r.method() === 'POST' && /\/training-sessions\/\d+\/cloturer$/.test(r.url())) clotures.push(r.url()) })
  await bouton(carte(), /^\s*Clôturer\s*$/).click({ timeout: 5000 }).catch(() => {})
  const fenetre = page.getByRole('dialog')
  const ouverte = await fenetre.waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false)
  const dialogue = ouverte ? await fenetre.innerText().catch(() => '') : null
  if (ouverte) await capturer(page, 'confirmation_cloture', fenetre)
  if (ouverte) await bouton(fenetre, /^\s*Garder la période\s*$/).click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(1500)
  noter('#785 : Clôturer demande confirmation, avec sa conséquence', controlerLaConfirmationDeCloture({ dialogue, appels: clotures.length }))
  await capturer(page, 'carte_en_cours', carte())
}

const navigateur = await chromium.launch()
const page = await (await navigateur.newContext()).newPage()
await parcourir(page).catch((e) => noter('parcours sans plantage', `erreur du parcours : ${String(e?.message ?? e).split('\n')[0].slice(0, 200)}`))
noter('aucune capture prise sous un chargeur', captures.length ? prisesSousChargeur.join(' ; ') : 'aucune capture prise')
await navigateur.close()

writeFileSync(join(sortie, 'sessions-creation.json'), JSON.stringify({ controles, captures, mesures }, null, 2))
writeFileSync(join(sortie, 'sessions-creation.md'), resumeMarkdown(controles, captures, mesures))
const rouges = controles.filter((c) => c.verdict === 'ROUGE')
console.log(`#783/#784/#817/#785 créer une formation puis une période : ${controles.length} contrôles, ${rouges.length} ROUGE, ${captures.length} captures`)
for (const r of rouges) console.log(`  ROUGE ${r.controle} : ${r.defaut}`)
process.exit(rouges.length ? 1 : 0)

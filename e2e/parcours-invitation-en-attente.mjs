// #871-d (recette du 22/12, VIS04, p. 24 « Invitation en attente ») — la gestion voit que le responsable d'une séance
// n'a pas encore activé son compte, et comment finaliser son accès. Les séances sont montées par
// e2e/invitation-en-attente.php : un TP de DEMAIN dont le responsable est un enseignant dédié EN ATTENTE, et un TP de
// contrôle dont le responsable est ACTIVÉ, dans la même classe. L'administrateur puis le coordinateur, à 1920 puis à 390 :
// 1. « Séances » (/admin/seances), la classe filtrée : la carte du TP dit « Invitation en attente d'activation »,
//    l'explication et le lien vers Utilisateurs ; celle du contrôle ne dit rien. « Activer Visio » du TP : la
//    confirmation dit l'attente et qui pourra démarrer ; elle est ANNULÉE (aucune requête toggle-visio) ;
// 2. la fiche de la classe (/classes/local/{id}) : les deux cartes, même constat ;
// 3. la fiche de chaque séance (/seances/{id}) : l'en-tête du TP le dit ; celui du contrôle, rien.
// Captures clair et sombre, mêmes noms avant/après :
// `captures/invitation-en-attente/<compte>_<étape>_<taille>_<thème>.png`, et la mention seule (`<étape>-mention`).
//
// Entrées : le jeu de e2e/ecole-lms.ps1, la sortie de e2e/invitation-en-attente.php, le dossier de sortie.
// Sorties : invitation-en-attente.json, invitation-en-attente.md, captures. Code de sortie 1 dès qu'un constat manque.
//
// Usage : node e2e/parcours-invitation-en-attente.mjs <jeu.json> <invitation-en-attente-prepare.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { constater, resumeInvitationEnAttente } from './invitation-en-attente.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-invitation-en-attente.mjs <jeu.json> <invitation-en-attente-prepare.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'invitation-en-attente')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000
const MENTION = '[data-test="invitation-en-attente"]'

const attendreRendu = (page) => page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
const visible = (loc, timeout = ATTENTE) => loc.waitFor({ state: 'visible', timeout }).then(() => true, () => false)
const texteDe = async (loc) => ((await visible(loc)) ? (await loc.innerText()).replace(/\s+/g, ' ').trim() : null)
const estListe = (r) => r.request().method() === 'GET' && new URL(r.url()).pathname.endsWith('/lms/seances/upcoming')

/**
 * Une visio laissée en cours par un pas précédent propose de la reprendre (R8), par-dessus l'écran et à tout moment du
 * chargement : le parcours n'y entre pas, il en sort par le geste réel (« Ne pas rejoindre » ne charge aucune salle).
 */
async function nePasRejoindre(page) {
  const bouton = page.getByRole('button', { name: 'Ne pas rejoindre' })
  if (await visible(bouton, 3000)) {
    await bouton.click()
    await attendreRendu(page)
  }
}

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

/** La page entière et, s'il est là, l'élément de la mention (ou sa carte), en clair puis en sombre. */
async function capturer(page, nom, taille, element) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${nom}_${taille.nom}_${theme}.png`), fullPage: true, animations: 'disabled' })
    if (element) {
      await element.screenshot({ path: join(dossier, `${nom}-mention_${taille.nom}_${theme}.png`), animations: 'disabled', timeout: 5000 })
        .catch(() => {})
    }
  }
  await basculer(page, false)
}

/**
 * La mention d'une carte : son texte et la cible de son lien ; `null` si la carte n'en porte pas. La mention est
 * attendue 5 s (elle paraît avec la carte) : son absence n'est pas un échec du parcours, les constats la disent.
 */
async function lireLaMention(carte) {
  const mention = carte.locator(MENTION).first()
  if (!(await visible(mention, 5000))) return null
  const texte = (await mention.innerText()).replace(/\s+/g, ' ').trim()
  const lien = await mention.locator('a').first().getAttribute('href', { timeout: 5000 }).catch(() => null)
  return { texte, lien }
}

/** Combien de mentions porte la carte du contrôle ; `null` si la carte est introuvable (rien n'est supposé). */
const compterLesMentions = async (carte) => ((await visible(carte)) ? carte.locator(MENTION).count() : null)

/** 1. « Séances », la classe filtrée : les deux cartes, puis la confirmation « Programmer en visio » du TP, annulée. */
async function lireLaListe(page, nom, taille, lectures) {
  const liste = page.waitForResponse(estListe, { timeout: ATTENTE }).catch(() => null)
  await page.goto(`${BASE}/admin/seances`, { waitUntil: 'domcontentloaded' })
  await liste
  await attendreRendu(page)
  await nePasRejoindre(page)
  const classeFiltre = page.locator('.filters-card select').filter({ has: page.locator(`option[value="${prepare.classe}"]`) }).first()
  if (await visible(classeFiltre)) {
    const relue = page.waitForResponse(estListe, { timeout: ATTENTE }).catch(() => null)
    await classeFiltre.selectOption(String(prepare.classe))
    await relue
    await attendreRendu(page)
  }
  const carte = page.locator(`.seance-card[data-seance-id="${prepare.attente.id}"]`)
  const controle = page.locator(`.seance-card[data-seance-id="${prepare.controle.id}"]`)
  lectures.listeMention = (await visible(carte)) ? await lireLaMention(carte) : null
  lectures.listeControle = await compterLesMentions(controle)
  await capturer(page, `${nom}_liste`, taille, lectures.listeMention ? carte.locator(MENTION).first() : carte)

  let programmations = 0
  const compter = (requete) => {
    if (requete.method() === 'POST' && /\/toggle-visio$/.test(new URL(requete.url()).pathname)) programmations += 1
  }
  const activer = carte.getByRole('button', { name: /Activer Visio/ })
  if (!(await visible(activer))) return
  await nePasRejoindre(page)
  page.on('request', compter)
  await activer.click()
  const dialogue = page.locator('.modal-container').last()
  await dialogue.getByText('Programmer en visio').first().waitFor({ timeout: ATTENTE }).catch(() => {})
  lectures.confirmation = await texteDe(dialogue)
  await capturer(page, `${nom}_confirmation`, taille, null)
  await dialogue.getByRole('button', { name: 'Annuler' }).click()
  await attendreRendu(page)
  page.off('request', compter)
  lectures.annulee = programmations
}

/** 2. La fiche de la classe : la carte du TP et celle du contrôle (« Séances à venir »). */
async function lireLaFiche(page, nom, taille, lectures) {
  const seances = page.waitForResponse(estListe, { timeout: ATTENTE }).catch(() => null)
  await page.goto(`${BASE}/classes/local/${prepare.classe}`, { waitUntil: 'domcontentloaded' })
  await seances
  await attendreRendu(page)
  await nePasRejoindre(page)
  const carteDe = (titre) => page.locator('.space-y-4 > div').filter({ has: page.locator('h3', { hasText: titre }) }).first()
  const carte = carteDe(prepare.attente.titre)
  lectures.ficheMention = (await visible(carte)) ? await lireLaMention(carte) : null
  lectures.ficheControle = await compterLesMentions(carteDe(prepare.controle.titre))
  await capturer(page, `${nom}_fiche`, taille, carte)
}

/** 3. La fiche de chaque séance, ouverte quand son titre paraît : l'en-tête du TP, puis celui du contrôle. */
async function lireLesDetails(page, nom, taille, lectures) {
  const ouvrir = async (seance) => {
    await page.goto(`${BASE}/seances/${seance.id}`, { waitUntil: 'domcontentloaded' })
    await attendreRendu(page)
    await nePasRejoindre(page)
    return visible(page.locator('h1', { hasText: seance.titre }).first())
  }
  lectures.detailMention = (await ouvrir(prepare.attente)) ? await lireLaMention(page) : null
  await capturer(page, `${nom}_detail`, taille, page.locator(MENTION).first())
  lectures.detailControle = (await ouvrir(prepare.controle)) ? await page.locator(MENTION).count() : null
}

async function parcourir(page, nom, taille, lectures) {
  await page.setViewportSize({ width: taille.width, height: taille.height })
  await lireLaListe(page, nom, taille, lectures)
  await lireLaFiche(page, nom, taille, lectures)
  await lireLesDetails(page, nom, taille, lectures)
  return null
}

const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const COMPTES = [['admin', jeu.comptes.admin], ['coordinateur', jeu.comptes.coordinateur]]
const contexte = { enseignant: prepare.enseignant }
const navigateur = await chromium.launch()
const resultats = []
try {
  for (const [nom, compte] of COMPTES) {
    const page = await (await navigateur.newContext()).newPage()
    const { connecte, alerte } = await connecter(page, BASE, compte, process.env.E2E_MOT_DE_PASSE)
    for (const taille of TAILLES) {
      const lectures = {}
      let echec = connecte ? null : `connexion refusée : ${alerte}`
      if (!echec) {
        try {
          echec = await parcourir(page, nom, taille, lectures)
        } catch (erreur) {
          echec = `erreur du parcours : ${journalDeLErreur(erreur)}`
          await page.screenshot({ path: join(dossier, `erreur_${nom}_${taille.nom}.png`), fullPage: true }).catch(() => {})
        }
      }
      resultats.push({ compte: nom, taille: taille.nom, echec, lectures, constats: constater(lectures, contexte) })
    }
    await page.context().close()
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'invitation-en-attente.json'), JSON.stringify({ prepare, resultats }, null, 2))
const { markdown, vert } = resumeInvitationEnAttente(resultats)
writeFileSync(join(sortie, 'invitation-en-attente.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

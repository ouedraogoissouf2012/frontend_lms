// #944 (conséquence de #870) — le coefficient PROPRE à une classe, au rendu. L'admin de l'école LMS, à 1920 puis à
// 390, sur SA classe du jeu (e2e/coefficient-de-classe.php, une par taille : deux matières de coefficient 1, un
// apprenant noté 16 et 8, aucun coefficient de classe) :
//   1. onglet Résultats : 12 de moyenne générale, la seconde matière « (coef. 1) » ;
//   2. page rechargée, onglet Matières : « Coefficient dans cette classe » sur la ligne, la liste sans coefficient ;
//   3. la fenêtre dit le coefficient hérité de la matière, champ vide ; 3 saisi : la phrase avant l'enregistrement ;
//      « Enregistrer le coefficient » : PATCH 200, `{"coefficient":3}` seul ; l'annonce ;
//   4. page rechargée : la fenêtre RELIT 3, propre à cette classe ;
//   5. onglet Résultats : 10 de moyenne générale, « (coef. 3) ».
// L'onglet Résultats n'est chargé qu'à sa première ouverture (#683) : chaque lecture du bilan se fait sur une page
// fraîche, l'écart est déclaré dans la PR.
// Captures clair et sombre, mêmes noms avant/après : `captures/coefficient-de-classe/<étape>_<taille>_<thème>.png`.
//
// Usage : node e2e/parcours-coefficient-de-classe.mjs <jeu.json> <coefficient-de-classe.json> <dossier de sortie>
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connecter } from './connexion.mjs'
import { TAILLES } from './formulaires.mjs'
import { appel, bouton } from './gestes.mjs'
import { ACTION, COEFFICIENT, ENREGISTRER, MATIERE_PONDEREE, constater, constatsCoefficient, moyenneLue, resumeCoefficient } from './coefficient-de-classe.mjs'

const [fichierJeu, fichierPrepare, sortie] = process.argv.slice(2)
if (!fichierJeu || !fichierPrepare || !sortie) {
  console.error('usage : parcours-coefficient-de-classe.mjs <jeu.json> <coefficient-de-classe.json> <sortie>')
  process.exit(2)
}
const BASE = 'http://127.0.0.1:4173'
const jeu = JSON.parse(readFileSync(fichierJeu, 'utf8'))
const prepare = JSON.parse(readFileSync(fichierPrepare, 'utf8'))
const dossier = join(sortie, 'captures', 'coefficient-de-classe')
mkdirSync(dossier, { recursive: true })
const ATTENTE = 15000

/** Le thème EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`). */
const basculer = (page, sombre) => page.evaluate((s) => {
  document.documentElement.classList.toggle('dark', s)
  document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
}, sombre)

async function capturer(page, etape, taille) {
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(page, sombre)
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(dossier, `${etape}_${taille.nom}_${theme}.png`), fullPage: true })
  }
  await basculer(page, false)
}

async function ouvrirLaClasse(page, id) {
  await page.goto(`${BASE}/classes/local/${id}`, { waitUntil: 'domcontentloaded' })
  await page.locator('.tabs-container').waitFor({ timeout: ATTENTE }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
}

/** Onglet Résultats d'une page FRAÎCHE : la moyenne générale de l'apprenant et l'en-tête du classement. */
async function lireLeBilan(page, classe) {
  await ouvrirLaClasse(page, classe.id)
  await page.locator('.tabs-nav button', { hasText: 'Résultats' }).click()
  const rangee = page.locator('.classement tbody tr', { hasText: classe.apprenant }).first()
  await rangee.waitFor({ timeout: ATTENTE }).catch(() => {})
  // Rang (td), apprenant (th), moyenne générale (td) : la seconde cellule td.
  return {
    moyenne: moyenneLue(await rangee.locator('td').nth(1).innerText().catch(() => '')),
    // Le texte, pas son rendu : `innerText` rend les en-têtes en capitales (`text-transform`), pas leur contenu.
    entete: ((await page.locator('.classement thead').textContent().catch(() => '')) ?? '').replace(/\s+/g, ' '),
  }
}

const ligne = (page) => page.locator('tbody tr', { hasText: MATIERE_PONDEREE }).first()
const lireLaFenetre = async (fenetre) => ({
  applique: (await fenetre.locator('[data-test="coefficient-applique"]').innerText().catch(() => '')).replace(/\s+/g, ' ').trim(),
  champ: await fenetre.locator('[data-champ="coefficient-de-classe"]').inputValue().catch(() => null),
})

async function ouvrirLaFenetre(page) {
  await ligne(page).getByRole('button', { name: ACTION, exact: true }).click()
  const fenetre = page.getByRole('dialog', { name: `${ACTION} : ${MATIERE_PONDEREE}`, exact: true })
  await fenetre.waitFor({ timeout: ATTENTE })
  return fenetre
}

async function parcourir(navigateur, taille) {
  const contexte = await navigateur.newContext({ viewport: { width: taille.width, height: taille.height } })
  const page = await contexte.newPage()
  const lectures = {}
  const fin = (echec) => ({ echec, lectures })
  try {
    const { connecte, alerte } = await connecter(page, BASE, jeu.comptes.admin, process.env.E2E_MOT_DE_PASSE)
    if (!connecte) return fin(`connexion refusée : ${alerte}`)
    const classe = prepare.classes[taille.nom]

    lectures.avant = await lireLeBilan(page, classe)
    await capturer(page, 'avant', taille)

    await ouvrirLaClasse(page, classe.id)
    await ligne(page).waitFor({ timeout: ATTENTE }).catch(() => {})
    lectures.liste = {
      action: await ligne(page).getByRole('button', { name: ACTION, exact: true }).isVisible().catch(() => false),
      // Le texte, pas son rendu : la classe `uppercase` des en-têtes ne change pas leur contenu.
      entetes: (await page.locator('.tabs-container thead th').allTextContents()).map((t) => t.trim()).join(' | '),
    }
    if (!lectures.liste.action) return fin(`aucun bouton « ${ACTION} » sur la ligne ${MATIERE_PONDEREE}`)

    const fenetre = await ouvrirLaFenetre(page)
    lectures.fenetre = await lireLaFenetre(fenetre)
    await capturer(page, 'fenetre', taille)
    await fenetre.locator('[data-champ="coefficient-de-classe"]').fill(String(COEFFICIENT))
    const recap = (await fenetre.locator('[data-test="recapitulatif"]').innerText().catch(() => '')).trim()
    const ecriture = appel(page, 'PATCH', /\/api\/classes\/\d+\/matieres\/\d+$/)
    await bouton(fenetre, ENREGISTRER).click()
    const reponse = await ecriture.catch(() => null)
    await fenetre.waitFor({ state: 'hidden', timeout: ATTENTE }).catch(() => {})
    let corps = null
    try { corps = JSON.stringify(JSON.parse(reponse?.request().postData() ?? 'null')) } catch { corps = reponse?.request().postData() ?? null }
    lectures.pose = {
      recap,
      statut: reponse?.status() ?? null,
      corps,
      annonce: (await page.locator('.programme-annonce').innerText().catch(() => '')).trim(),
    }
    await capturer(page, 'pose', taille)

    await ouvrirLaClasse(page, classe.id)
    const relue = await ouvrirLaFenetre(page)
    lectures.relu = await lireLaFenetre(relue)
    await capturer(page, 'relu', taille)
    await bouton(relue, 'Annuler').click()

    lectures.apres = await lireLeBilan(page, classe)
    await capturer(page, 'apres', taille)
    return fin(null)
  } catch (erreur) {
    // Un échec du parcours se VOIT : l'écran au moment de l'erreur, sous un nom fixe.
    await page.screenshot({ path: join(dossier, `erreur_${taille.nom}.png`), fullPage: true }).catch(() => {})
    throw erreur
  } finally {
    await contexte.close()
  }
}

/** L'erreur et son journal Playwright : la première ligne seule ne dit ni quel élément ni pourquoi. */
const journalDeLErreur = (erreur) => String(erreur?.message ?? erreur).split('\n').map((l) => l.trim()).filter(Boolean)
  .slice(0, 14).join(' | ').slice(0, 1500)

const navigateur = await chromium.launch()
const resultats = []
try {
  for (const taille of TAILLES) {
    try {
      const { echec, lectures } = await parcourir(navigateur, taille)
      resultats.push({ taille: taille.nom, echec, constats: constater(constatsCoefficient(), lectures) })
    } catch (erreur) {
      resultats.push({ taille: taille.nom, echec: `erreur du parcours : ${journalDeLErreur(erreur)}`, constats: [] })
    }
  }
} finally {
  await navigateur.close()
}

writeFileSync(join(sortie, 'coefficient-de-classe.json'), JSON.stringify({ resultats }, null, 2))
const { markdown, vert } = resumeCoefficient(resultats)
writeFileSync(join(sortie, 'coefficient-de-classe.md'), markdown)
console.log(markdown)
process.exit(vert ? 0 : 1)

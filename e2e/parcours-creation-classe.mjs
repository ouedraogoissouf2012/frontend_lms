// Parcours fonctionnel de la CRÉATION D'UNE CLASSE (#632) : l'admin d'une école autonome crée une classe par le
// formulaire « Nouvelle classe » de l'écran « Classes et codes d'inscription », puis tente le MÊME code une seconde
// fois. Chaque geste est relu à l'écran ET dans `GET /classes` (le serveur fait foi).
//   - école LMS : la classe créée apparaît (avec sa capacité) ; le code en double est refusé par un 422
//     `class_code_already_used` (lms_backend#1521), dit par le texte du front RELIÉ au champ du code, sans
//     seconde classe ;
//   - école KLASSCI : l'écran est fermé (capacité `peutInscrireLocalement`) : NON TESTÉ, déclaré.
// #868-a (recette CL03, CL06, CL09, CL10) : le formulaire dit « Nom de la classe » et « Référence interne » ; la
// capacité est un CHOIX (« Nombre de places » ou « Sans limite ») ; le code d'inscription est émis avec la classe
// (case cochée par défaut) et l'annonce de la page le montre. Depuis #867-a, le formulaire vit dans la fenêtre
// « Nouvelle classe » : l'outil l'OUVRE (avant #868-a, il l'attendait sur la page et rendait NON TESTÉ en école LMS).
import { ATTENTE, appel, bouton, refusServeur } from './gestes.mjs'
import { lireApi } from './fonctionnels.mjs'

export const DONNEES_CREATION = Object.freeze({ libelle: 'Classe creee E2E 632', doublon: 'Classe doublon E2E 632', code: 'E2E-632', capacite: 20 })
const ECRAN = '/admin/enrolment-codes'

// Le texte du catalogue du front (src/constants/errorMessages.js, `classeCodeDejaEmploye`), recopié : l'outil est
// copié seul en CI. Son égalité avec le catalogue est verrouillée par tests/unit/e2eParcoursCreationClasse.test.js.
export const TEXTE_CODE_DEJA_EMPLOYE = 'Ce code est déjà employé par une autre classe de votre établissement : choisissez-en un autre, ou laissez-le vide.'

const nonTesteKlassci = { nonTeste: 'sans objet : en école KLASSCI, les classes viennent de KLASSCI ; l’écran des classes locales est fermé (peutInscrireLocalement)' }
const lignesDe = (corps) => (Array.isArray(corps?.data) ? corps.data : [])

/**
 * La classe créée relue : le code d'inscription rendu par le serveur ET montré par l'annonce (#868-a, CL10), sa carte
 * à l'écran (avec sa capacité), et sa ligne dans `GET /classes`.
 */
export function jugerCreation({ statut, codeRendu, codeAnnonce, carte, api }, { libelle, code, capacite }) {
  if (statut !== 201) return { confirme: false, ecart: `POST /classes rend HTTP ${statut}, 201 attendu` }
  if (typeof codeRendu !== 'string' || !codeRendu) return { confirme: false, ecart: `le serveur ne rend pas le code d’inscription demandé (${JSON.stringify(codeRendu)})` }
  if (codeAnnonce !== codeRendu) return { confirme: false, ecart: `l’annonce montre « ${codeAnnonce} », le serveur a rendu « ${codeRendu} »` }
  if (!carte) return { confirme: false, ecart: 'la classe créée n’apparaît pas à l’écran rechargé' }
  if (!carte.includes(`Capacité : ${capacite} élèves`)) return { confirme: false, ecart: `la carte ne dit pas « Capacité : ${capacite} élèves » : « ${carte.slice(0, 120)} »` }
  if (api.statut !== 200) return { confirme: false, ecart: `GET /classes rend HTTP ${api.statut}` }
  const ligne = lignesDe(api.corps).find((c) => c?.libelle === libelle)
  if (!ligne) return { confirme: false, ecart: 'GET /classes ne porte pas la classe créée' }
  if (ligne.code !== code || ligne.effectif !== capacite) return { confirme: false, ecart: `GET /classes porte code ${JSON.stringify(ligne.code)} et effectif ${JSON.stringify(ligne.effectif)}` }
  return { confirme: true, preuve: `code d’inscription ${codeRendu} montré par l’annonce ; carte rechargée « ${libelle} », capacité ${capacite} ; GET /classes : code ${code}, effectif ${capacite}` }
}

/** Le code en double relu : 422, le texte du front relié au champ du code, et aucune seconde classe. */
export function jugerDoublon({ statut, decritCode, invalide, api }, { doublon }) {
  if (statut !== 422) return { confirme: false, ecart: `le même code une seconde fois rend HTTP ${statut}, 422 attendu (lms_backend#1521)` }
  if (!String(decritCode).includes(TEXTE_CODE_DEJA_EMPLOYE)) return { confirme: false, ecart: `le champ du code n’est pas décrit par le texte du front : « ${String(decritCode).slice(0, 120)} »` }
  if (invalide !== 'true') return { confirme: false, ecart: 'le champ du code n’est pas marqué invalide (aria-invalid)' }
  if (api.statut !== 200) return { confirme: false, ecart: `GET /classes rend HTTP ${api.statut}` }
  if (lignesDe(api.corps).some((c) => c?.libelle === doublon)) return { confirme: false, ecart: 'une seconde classe a été créée avec le même code' }
  return { confirme: true, preuve: 'HTTP 422 ; texte du front relié au champ du code (aria-invalid) ; aucune seconde classe' }
}

/** L'écran des classes, puis la fenêtre « Nouvelle classe » ouverte (#867-a). */
async function ecran(page, base) {
  await page.goto(`${base}${ECRAN}`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Nouvelle classe', exact: true }).first().click({ timeout: ATTENTE })
  await page.locator('form.classe-creation').waitFor({ state: 'visible', timeout: ATTENTE })
}

/** Remplit le formulaire (#868-a : nom, référence, CHOIX de la capacité, code coché par défaut) et envoie. */
async function creer(page, { libelle, code, capacite }) {
  const form = page.locator('form.classe-creation')
  await form.getByLabel('Nom de la classe', { exact: true }).fill(libelle)
  await form.getByLabel('Référence interne (facultative)', { exact: true }).fill(code)
  if (capacite) {
    await form.getByRole('radio', { name: 'Nombre de places', exact: true }).check()
    await form.getByLabel('Places', { exact: true }).fill(String(capacite))
  } else {
    await form.getByRole('radio', { name: 'Sans limite', exact: true }).check()
  }
  const reponse = appel(page, 'POST', '/classes')
  await bouton(form, 'Créer la classe').click()
  return reponse
}

const lireClasses = (page) => lireApi(page, '/classes?per_page=100')

export const ETAPES_CREATION = Object.freeze([
  {
    cle: 'creer', compte: 'admin', libelle: 'créer une classe par le formulaire « Nouvelle classe »', requiert: [],
    action: async (ctx) => {
      if (ctx.jeu.ecole === 'klassci') return nonTesteKlassci
      const page = ctx.pages.admin
      await ecran(page, ctx.base)
      const reponse = creer(page, ctx.donnees)
      const refus = await refusServeur(page, reponse, 'la création de la classe')
      if (refus) return refus
      const rendue = await reponse
      const corps = await rendue.json().catch(() => null)
      // #868-a (CL10) : l'annonce de la page montre le code émis avec la classe.
      const annonce = page.locator('[data-test="code-cree"]').first()
      await annonce.waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
      ctx.etat.creer = { statut: rendue.status(), codeRendu: corps?.data?.code_inscription, codeAnnonce: (await annonce.inputValue().catch(() => null)) }
      return {}
    },
    relecture: async (ctx) => {
      const page = ctx.pages.admin
      // La liste rechargée, fenêtre FERMÉE : c'est la carte de la page qui est relue.
      await page.goto(`${ctx.base}${ECRAN}`, { waitUntil: 'domcontentloaded' })
      const carte = page.locator('.code-card').filter({ has: page.getByRole('heading', { name: ctx.donnees.libelle, exact: true }) })
      await carte.waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
      return jugerCreation({ ...ctx.etat.creer, carte: (await carte.count()) ? await carte.innerText() : null, api: await lireClasses(page) }, ctx.donnees)
    },
  },
  {
    cle: 'doublon', compte: 'admin', libelle: 'le même code une seconde fois : refusé, dit sous le champ', requiert: ['creer'],
    action: async (ctx) => {
      const page = ctx.pages.admin
      await ecran(page, ctx.base)
      // Le 422 est ATTENDU : ce n'est pas un refus du produit, c'est la relecture qui le juge.
      ctx.etat.doublon = { statut: (await creer(page, { ...ctx.donnees, libelle: ctx.donnees.doublon })).status() }
      return {}
    },
    relecture: async (ctx) => {
      const page = ctx.pages.admin
      const code = page.locator('form.classe-creation').getByLabel('Référence interne (facultative)', { exact: true })
      await page.waitForFunction(() => document.querySelector('form.classe-creation [data-champ="code"]')?.getAttribute('aria-invalid') === 'true', null, { timeout: ATTENTE }).catch(() => {})
      const ids = ((await code.getAttribute('aria-describedby')) ?? '').split(/\s+/).filter(Boolean)
      const textes = await Promise.all(ids.map((id) => page.locator(`[id="${id}"]`).innerText().catch(() => '')))
      return jugerDoublon({ ...ctx.etat.doublon, decritCode: textes.join(' '), invalide: await code.getAttribute('aria-invalid'), api: await lireClasses(page) }, ctx.donnees)
    },
  },
])

// Parcours fonctionnel de la CRÉATION D'UN COMPTE (#648, #788) : l'admin d'une école autonome crée un ENSEIGNANT puis
// un ÉLÈVE par le formulaire « Nouvel utilisateur » de `/admin/users`, SANS mot de passe : le compte naît en attente et
// s'active par un lien (lms#1883). Le serveur E2E n'a pas de canal de courriel (MAIL_MAILER=log) : l'écran rend alors le
// lien de SECOURS, que l'outil relit. Chacun ACTIVE ensuite son compte par ce lien puis se CONNECTE, dans un navigateur
// neuf. Chaque création est relue à l'écran ET dans `GET /admin/users` (le serveur fait foi) :
//   - l'enseignant figure dans la liste (l'annuaire local liste tous les enseignants de l'école) ;
//   - l'élève, SANS classe, n'y figure pas encore (les élèves de la liste sont lus dans les classes) : l'annonce le
//     dit, et l'API le porte ;
//   - école KLASSCI : le formulaire est fermé (capacité `peutInscrireLocalement`) : NON TESTÉ, déclaré.
// Le mot de passe choisi à l'activation est celui du run (E2E_MOT_DE_PASSE, aléatoire et masqué), jamais écrit dans le
// dépôt.
import { ATTENTE, appel, bouton, refusServeur } from './gestes.mjs'
import { lireApi } from './fonctionnels.mjs'
import { connecter } from './connexion.mjs'

export const DONNEES_COMPTE = Object.freeze({
  enseignant: Object.freeze({ nom: 'Enseignant Trois E2E 648', courriel: 'ens3-648@e2e.test', role: 'enseignant', accueil: '/teacher/dashboard', dansLaListe: true }),
  etudiant: Object.freeze({ nom: 'Eleve Sept E2E 648', courriel: 'eleve7-648@e2e.test', role: 'etudiant', accueil: '/student/dashboard', dansLaListe: false }),
})

// Les libellés du composant (src/components/admin/CompteCreation.vue), recopiés : l'outil est copié seul en CI. Leur
// égalité est verrouillée par tests/unit/e2eParcoursCreationCompte648.test.js.
// #869 (ENS02, ENS03) : « Adresse e-mail », et le bouton dit l'invitation.
export const ETIQUETTES = Object.freeze({ nom: 'Nom complet', courriel: 'Adresse e-mail', role: 'Rôle', bouton: 'Créer le compte et envoyer l’invitation' })
// #787 : le bouton de la page (AdminUsers.vue) qui ouvre le formulaire, replié au chargement.
export const OUVRIR = 'Nouvel utilisateur'

const ECRAN = '/admin/users'
const RECHERCHE = 'Rechercher par nom, adresse e-mail ou matricule…'
const nonTesteKlassci = { nonTeste: 'sans objet : en école KLASSCI, les comptes viennent de KLASSCI ; le formulaire « Nouvel utilisateur » est fermé (peutInscrireLocalement)' }
// GET /admin/users est PAGINÉ (UserListPresenter::paginated, lms) : les lignes sont dans `data.data`.
const lignesDe = (corps) => (Array.isArray(corps?.data?.data) ? corps.data.data : [])

/** La relecture vise le courriel (`q`) : la pagination ne peut pas cacher le compte créé. */
export const cheminRelecture = (d) => `/admin/users?q=${encodeURIComponent(d.courriel)}&per_page=100`

/**
 * La création relue : 201, l'annonce, le lien de secours à l'écran, la ligne à l'écran (enseignant seulement), et
 * `GET /admin/users` au bon rôle, EN ATTENTE d'activation (#788).
 */
export function jugerCreation({ statut, annonce, lien, ligneEcran, api }, d) {
  if (statut !== 201) return { confirme: false, ecart: `POST /users rend HTTP ${statut}, 201 attendu` }
  if (!String(annonce ?? '').includes(d.nom)) return { confirme: false, ecart: `l’annonce ne nomme pas le compte créé : « ${String(annonce ?? '').slice(0, 120)} »` }
  if (!cheminDuLien(lien)) return { confirme: false, ecart: 'aucun lien d’activation de secours à l’écran (serveur sans canal de courriel)' }
  if (d.dansLaListe && !ligneEcran) return { confirme: false, ecart: 'le compte créé n’apparaît pas dans la liste rechargée' }
  if (api.statut !== 200) return { confirme: false, ecart: `GET /admin/users rend HTTP ${api.statut}` }
  const ligne = lignesDe(api.corps).find((u) => u?.email === d.courriel)
  if (!ligne) return { confirme: false, ecart: 'GET /admin/users ne porte pas le compte créé' }
  if (ligne.role !== d.role) return { confirme: false, ecart: `GET /admin/users porte le rôle ${JSON.stringify(ligne.role)}, ${d.role} attendu` }
  if (ligne.activation_en_attente !== true) return { confirme: false, ecart: `GET /admin/users porte activation_en_attente ${JSON.stringify(ligne.activation_en_attente)}, true attendu` }
  const ecran = d.dansLaListe ? 'sa ligne dans la liste rechargée' : 'annonce (sans classe, hors de la liste)'
  return { confirme: true, preuve: `HTTP 201 ; ${ecran} ; lien de secours à l’écran ; GET /admin/users : ${d.courriel}, rôle ${d.role}, en attente d’activation` }
}

/**
 * Le chemin `/activation/{jeton}` du lien de secours, ou '' s'il n'en est pas un. L'outil l'ouvre sur SA base : l'adresse
 * du front configurée côté serveur n'est pas forcément celle que le run sert.
 */
export function cheminDuLien(lien) {
  try {
    const { pathname } = new URL(String(lien ?? ''))
    return /^\/activation\/[^/]+$/.test(pathname) ? pathname : ''
  } catch {
    return ''
  }
}

/** L'activation puis la connexion du compte créé : 200 à l'activation, connecté, et arrivé sur SON tableau de bord. */
export function jugerConnexion({ activation, connecte, alerte, chemin }, d) {
  if (activation !== 200) return { confirme: false, ecart: `POST /activation rend HTTP ${activation}, 200 attendu` }
  if (!connecte) return { confirme: false, ecart: `connexion refusée : « ${alerte || 'aucun message'} »` }
  if (!String(chemin).startsWith(d.accueil)) return { confirme: false, ecart: `connecté, mais arrivé sur ${chemin}, ${d.accueil} attendu` }
  return { confirme: true, preuve: `compte activé par son lien (HTTP 200) ; connecté avec le mot de passe choisi ; arrivé sur ${chemin}` }
}

async function ecran(page, base) {
  await page.goto(`${base}${ECRAN}`, { waitUntil: 'domcontentloaded' })
  // #787 : le formulaire est replié derrière « Nouvel utilisateur ». Le bouton est cliqué s'il est là (avant #787, le
  // formulaire était toujours déplié), puis on ATTEND le formulaire visible, sans délai fixe.
  const ouvrir = page.getByRole('button', { name: OUVRIR, exact: true })
  await ouvrir.or(page.locator('form.compte-creation')).first().waitFor({ state: 'visible', timeout: ATTENTE })
  if (await ouvrir.isVisible()) await ouvrir.click()
  await page.locator('form.compte-creation').waitFor({ state: 'visible', timeout: ATTENTE })
}

/** Remplit le formulaire (aucun mot de passe, #788) et envoie ; rend la réponse de `POST /users`. */
async function creer(page, d) {
  const form = page.locator('form.compte-creation')
  await form.getByLabel(ETIQUETTES.nom, { exact: true }).fill(d.nom)
  await form.getByLabel(ETIQUETTES.courriel, { exact: true }).fill(d.courriel)
  await form.getByLabel(ETIQUETTES.role, { exact: true }).selectOption(d.role)
  const reponse = appel(page, 'POST', '/users')
  await bouton(form, ETIQUETTES.bouton).click()
  return reponse
}

function etapeCreation(cle, quel, libelle) {
  return {
    cle, compte: 'admin', libelle, requiert: [],
    action: async (ctx) => {
      if (ctx.jeu.ecole === 'klassci') return nonTesteKlassci
      const page = ctx.pages.admin
      await ecran(page, ctx.base)
      const reponse = creer(page, ctx.donnees[quel])
      const refus = await refusServeur(page, reponse, `la création du compte ${quel}`)
      if (refus) return refus
      ctx.etat[cle] = { statut: (await reponse).status() }
      return {}
    },
    relecture: async (ctx) => {
      const page = ctx.pages.admin
      const d = ctx.donnees[quel]
      const statut = page.locator('form.compte-creation [role="status"]')
      await statut.filter({ hasText: d.nom }).waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
      const annonce = await statut.innerText().catch(() => '')
      const champLien = page.locator('form.compte-creation [data-champ="lien-secours"]')
      const lien = (await champLien.count()) ? await champLien.inputValue() : ''
      // Le lien sert à l'étape de connexion : il n'est jamais écrit dans un rapport (il ouvre le compte).
      ctx.etat[cle].lien = lien
      await page.getByPlaceholder(RECHERCHE).fill(d.courriel)
      const ligne = page.locator('tr.user-row').filter({ hasText: d.courriel })
      if (d.dansLaListe) await ligne.first().waitFor({ state: 'visible', timeout: ATTENTE }).catch(() => {})
      const ligneEcran = (await ligne.count()) ? await ligne.first().innerText() : null
      return jugerCreation({ statut: ctx.etat[cle].statut, annonce, lien, ligneEcran, api: await lireApi(page, cheminRelecture(d)) }, d)
    },
  }
}

/** Ouvre le lien de secours sur la base du run et choisit le mot de passe ; rend le statut de `POST /activation`. */
async function activer(page, base, lien, motDePasse) {
  const chemin = cheminDuLien(lien)
  if (!chemin) return null
  await page.goto(`${base}${chemin}`, { waitUntil: 'domcontentloaded' })
  await page.locator('#password').waitFor({ state: 'visible', timeout: ATTENTE })
  await page.fill('#password', motDePasse)
  await page.fill('#password_confirmation', motDePasse)
  const reponse = appel(page, 'POST', '/activation')
  await bouton(page, 'Enregistrer').click()
  return (await reponse).status()
}

function etapeConnexion(cle, quel, creation, libelle) {
  return {
    cle, compte: 'anonyme', libelle, requiert: [creation],
    action: async (ctx) => {
      // Un navigateur NEUF : aucune session de l'admin ni d'un autre compte ne s'y mêle.
      const contexte = await ctx.pages.anonyme.context().browser().newContext()
      const page = await contexte.newPage()
      try {
        const d = ctx.donnees[quel]
        const activation = await activer(page, ctx.base, ctx.etat[creation]?.lien, process.env.E2E_MOT_DE_PASSE)
        if (activation !== 200) {
          ctx.etat[cle] = { activation }
          return {}
        }
        const { connecte, alerte } = await connecter(page, ctx.base, d.courriel, process.env.E2E_MOT_DE_PASSE)
        // Quitter /login ne suffit pas : on attend l'arrivée sur le tableau de bord (la redirection passe par `/`).
        if (connecte) await page.waitForURL((u) => u.pathname.startsWith(d.accueil), { timeout: ATTENTE }).catch(() => {})
        ctx.etat[cle] = { activation, connecte, alerte, chemin: new URL(page.url()).pathname }
      } finally {
        await contexte.close()
      }
      return {}
    },
    relecture: async (ctx) => jugerConnexion(ctx.etat[cle], ctx.donnees[quel]),
  }
}

export const ETAPES_COMPTE = Object.freeze([
  etapeCreation('creer-enseignant', 'enseignant', 'créer un enseignant par « Nouvel utilisateur » (sans mot de passe, lien d’activation)'),
  etapeCreation('creer-eleve', 'etudiant', 'créer un élève par « Nouvel utilisateur » (sans mot de passe, lien d’activation)'),
  etapeConnexion('connexion-enseignant', 'enseignant', 'creer-enseignant', 'l’enseignant créé active son compte par le lien, puis se connecte'),
  etapeConnexion('connexion-eleve', 'etudiant', 'creer-eleve', 'l’élève créé active son compte par le lien, puis se connecte'),
])

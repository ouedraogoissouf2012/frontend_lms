import { reactive, ref } from 'vue'
import { creerCompte } from '@/services/adminUsers'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { ROLES, getRoleDisplayName } from '@/constants/roles'
import { rangerRefus } from '@/utils/refusDeCompte'

/**
 * Créer un compte (#648), `POST /users` (CreateUserRequest). Personne ne choisit le mot de passe d'autrui (#788,
 * lms#1883) : le compte naît EN ATTENTE et la personne reçoit par courriel un lien pour choisir le sien. L'annonce dit
 * à qui le lien part, d'après la réponse du serveur (`activation_envoyee_a`, `activation_envoi`) ; s'il ne part pas par
 * courriel, le lien de SECOURS (`activation_url`, réservé à l'administration) est montré pour être transmis.
 *
 * Contrôle local d'abord, sans appel réseau (nom, courriel, rôle). Puis les refus du serveur, chacun à SA place
 * (`rangerRefus`, partagé avec les actions sur un compte, #656 b) :
 *   - un 422 de validation : chaque erreur sous SON champ (`name`, `email`, `role`) ; une erreur sur un champ absent de
 *     l'écran va au message général ;
 *   - sans réponse, en 5xx ou sur un succès illisible : le serveur a PEUT-ÊTRE créé le compte. La création est dite
 *     incertaine et la liste est relue, pour qu'un second clic ne heurte pas un compte déjà né ;
 *   - tout autre refus (403 `no_institution`, 429) : le message du catalogue, rien n'a été créé.
 * La saisie est GARDÉE sur un refus, VIDÉE sur un succès.
 */
export const CHAMPS_COMPTE = Object.freeze(['nom', 'courriel', 'role'])

/** Le champ de l'écran pour un champ du contrat serveur. */
const CHAMP_DU_SERVEUR = Object.freeze({ name: 'nom', email: 'courriel', role: 'role' })

const COURRIEL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const vide = () => Object.fromEntries(CHAMPS_COMPTE.map((c) => [c, '']))

/**
 * #869 : `roleInitial` présélectionne un rôle (« Ajouter un enseignant ») ; il est rétabli après chaque création.
 * `compteCree` garde le dernier compte créé (relu du serveur), pour la suite qu'on lui propose.
 *
 * @param {{ roles: import('vue').Ref<string[]>, roleInitial?: string, onCree: (compte: object) => void,
 *   onIncertain: () => void }} options
 */
export function useCompteCreation({ roles, roleInitial = '', onCree, onIncertain }) {
  const saisie = reactive({ ...vide(), role: roleInitial })
  const erreurs = reactive(vide())
  const erreur = ref('')
  const annonce = ref('')
  // Le lien de secours, quand aucun courriel ne part : l'admin le transmet lui-même (#788).
  const lienDeSecours = ref('')
  const occupe = ref(false)
  // #787 : le rôle du dernier compte créé, pour proposer l'étape suivante ; vidé à chaque envoi.
  const roleCree = ref('')
  const compteCree = ref(null)

  const effacer = (cible) => { for (const c of CHAMPS_COMPTE) cible[c] = '' }

  function controler() {
    const nom = saisie.nom.trim()
    const courriel = saisie.courriel.trim()
    if (!nom) erreurs.nom = ERROR_MESSAGES.compteNomRequis
    if (!COURRIEL.test(courriel)) erreurs.courriel = ERROR_MESSAGES.compteCourrielRequis
    if (!roles.value.includes(saisie.role)) erreurs.role = ERROR_MESSAGES.compteRoleRequis
    if (CHAMPS_COMPTE.some((c) => erreurs[c])) return null
    return { nom, courriel, role: saisie.role }
  }

  /** L'annonce du succès : qui, avec quel rôle, et où part son lien d'activation (lu sur la réponse). */
  function annoncer(valeurs, compte) {
    const base = `Compte « ${valeurs.nom} » créé (${getRoleDisplayName(valeurs.role)}).`
    const adresse = compte.activation_envoyee_a
    const lien = adresse
      ? `Un lien d'activation est envoyé à ${adresse} : la personne y choisira son mot de passe.`
      : compte.activation_url
        ? 'Aucun courriel ne part : transmettez-lui le lien d\'activation ci-dessous.'
        : 'Aucun courriel ne part : un administrateur peut lui transmettre son lien d\'activation.'
    // #656 (a) : un élève qu'aucune classe n'inscrit figure dans la liste dès sa création, sans classe.
    // #787 : la page met le compte en évidence dans sa liste ; l'annonce le dit, là où le focus continue (R3).
    const evidence = 'Il est mis en évidence dans la liste.'
    return valeurs.role === ROLES.ETUDIANT
      ? `${base} ${lien} Il figure dès maintenant dans la liste, sans classe, jusqu'à son inscription (code d'inscription ou import). ${evidence}`
      : `${base} ${lien} ${evidence}`
  }

  async function creer() {
    if (occupe.value) return false
    effacer(erreurs)
    erreur.value = ''
    annonce.value = ''
    lienDeSecours.value = ''
    roleCree.value = ''
    compteCree.value = null
    const valeurs = controler()
    if (!valeurs) return false
    occupe.value = true
    try {
      const reponse = await creerCompte(valeurs)
      const compte = reponse?.data
      if (!compte || typeof compte !== 'object') throw Object.assign(new Error('réponse illisible'), { userMessage: ERROR_MESSAGES.unknown })
      annonce.value = annoncer(valeurs, compte)
      lienDeSecours.value = !compte.activation_envoyee_a && typeof compte.activation_url === 'string' ? compte.activation_url : ''
      roleCree.value = valeurs.role
      compteCree.value = compte
      effacer(saisie)
      saisie.role = roleInitial
      onCree(compte)
      return true
    } catch (err) {
      const incertain = rangerRefus(err, {
        erreurs, erreur, champDuServeur: CHAMP_DU_SERVEUR, incertitude: ERROR_MESSAGES.compteCreationIncertaine,
      })
      if (incertain) onIncertain()
      return false
    } finally {
      occupe.value = false
    }
  }

  return { saisie, erreurs, erreur, annonce, lienDeSecours, occupe, roleCree, compteCree, creer }
}

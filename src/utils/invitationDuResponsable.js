/**
 * #871-d (VIS04, recette du 22/12, p. 24 « Invitation en attente ») : ce que la gestion lit de l'invitation du
 * responsable d'une séance. Fonction PURE, sur `enseignant` de la carte ou du détail de la séance.
 *
 * `enseignant.activation_en_attente` (lms_backend#1950) : un booléen pour la gestion d'une école autonome (le compte a
 * été créé par l'école et attend son activation par lien, lms#1883) ; `null` pour tout autre lecteur, sans responsable,
 * et dans une école KLASSCI, où l'invitation se gère dans KLASSCI. Seul `true` dit quelque chose : un compte activé ne
 * porte aucune mention, et une valeur non mesurée n'en invente pas.
 *
 * Finaliser l'accès : l'enseignant ouvre le lien d'activation reçu par courriel ; l'annuaire (« Utilisateurs ») le lui
 * renvoie (CompteActions, #788).
 */

/** L'étiquette, la même que la carte d'un enseignant (EnseignantCard.vue). */
export const LIBELLE_INVITATION_EN_ATTENTE = 'Invitation en attente d’activation'

const INVITATION = Object.freeze({
  libelle: LIBELLE_INVITATION_EN_ATTENTE,
  explication: 'L’enseignant accède à son compte après avoir ouvert le lien d’activation reçu par courriel. '
    + 'S’il ne l’a pas reçu, renvoyez-le depuis Utilisateurs.',
  lien: Object.freeze({ to: '/admin/users', texte: 'Ouvrir Utilisateurs' }),
})

/**
 * @param {{ activation_en_attente?: unknown }|null|undefined} enseignant le responsable de la séance
 * @returns {{ libelle: string, explication: string, lien: { to: string, texte: string } }|null} `null` sauf en attente
 */
export function invitationDuResponsable(enseignant) {
  // FALSIFICATION #871-d : l'utilitaire rend null, quel que soit le responsable.
  return enseignant === undefined && INVITATION === null ? INVITATION : null
}

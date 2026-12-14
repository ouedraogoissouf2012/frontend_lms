/**
 * Messages des refus de la visioconférence, extraits d'`errorMessages.js` pour qu'il puisse grandir sans dépasser la
 * taille d'un fichier (D72-a). Aucun changement de comportement : `ERROR_MESSAGES` les étale, et reste la seule API
 * publique (clés inchangées). Import RELATIF (graphe contrat).
 */
export const VISIO_ERROR_MESSAGES = Object.freeze({
  // #429 : refus d'entrée en visio (POST /lms/seances/{id}/join, ParticipantValidationService).
  // Chaque message suit la CONDITION serveur, et son recours change vraiment quelque chose.
  // not_enrolled : l'élève n'est pas parmi les élèves ACTIFS de la classe de la séance.
  visioNotEnrolled: "Vous ne figurez pas parmi les élèves actifs de la classe de cette séance. Adressez-vous à votre établissement.",
  // no_classe_id : la séance n'a pas de classe (toute séance locale aujourd'hui) ; le
  // formateur ne peut pas la rattacher depuis l'écran : seul l'établissement le peut.
  visioNoClasse: "Cette séance n'est rattachée à aucune classe : la visioconférence n'est pas accessible. Adressez-vous à votre établissement.",
  visioNotEnabled: "La visioconférence n'est pas activée pour cette séance.",
  visioNotStarted: "La visioconférence n'a pas encore commencé. Attendez que l'enseignant la démarre.",
  visioEnded: 'La visioconférence est terminée.',
  // `seance_past` : la séance passée est VERROUILLÉE (#1107, lms_backend#1121). Un texte juste dans tous les
  // contextes du motif : démarrer ou rejoindre la visio, modifier la séance.
  seancePassee: 'Cette séance est passée : elle est verrouillée (ni modification, ni visio).',
  // `visio_consignee` (lms_backend#1888) : le texte du serveur, qui dit quoi faire.
  visioConsignee: 'Les présences de cette séance sont déjà arrêtées. Créez une nouvelle séance pour reprendre le cours.',
  // #816 : un retour après coupure (`participation_closed`) qui ne tient pas, ou qui échoue sans motif : la salle se
  // ferme en le disant. Rejoindre de nouveau ouvre une nouvelle session de présence.
  presenceNonRetablie: "Votre présence n'a pas pu être rétablie dans le cours. Rejoignez de nouveau la visioconférence.",
  visioTeacherNotOwner: "Vous n'êtes pas l'enseignant de cette séance : vous ne pouvez pas en rejoindre la visioconférence.",
  visioRoleRefused: 'Votre rôle ne permet pas de rejoindre cette visioconférence.',
  // tenant_not_resolved : le COMPTE n'a pas d'établissement ; se reconnecter n'y change rien.
  visioNoInstitution: "Votre compte n'est rattaché à aucun établissement : la visioconférence n'est pas accessible. Adressez-vous à votre administration.",
})

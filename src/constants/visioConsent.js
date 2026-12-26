/**
 * Finalités de consentement visio (#333), et ce que la fenêtre « Rejoindre le cours » en dit à chaque rôle (#859).
 *
 * Trois clés distinctes : accepter d'être filmé pour le groupe n'est pas accepter la réutilisation sur une autre
 * session. Le consentement porte sur le COMPTE, pour toutes ses séances, jusqu'à son retrait (backend
 * `VisioConsentService` : dépôt sans séance, `seance_id` nul).
 *
 * ## Chaque phrase est adossée au serveur (#859, #897)
 *
 * Seul l'enseignant propriétaire de la séance lance l'enregistrement, et seulement si SA case Captation est cochée
 * (`SeanceRecordingAccessService::canControl`, `SeanceRecordingControlService::start`). La vidéo devient un chapitre de
 * la leçon de même matière et même classe (`SeanceRecordingAttachmentResolver`), sans téléchargement (`allow_download`
 * faux), puis purgée après la durée de conservation (`recordings:purge`).
 *
 * Qui la revoit (lms_backend#1917, `DiffusionDesEnregistrements`, ADR-1917-01) : la gestion et l'enseignant qui l'a
 * lancée, toujours ; les apprenants de la classe, une fois la leçon publiée, seulement si l'enseignant a accordé la
 * Diffusion, et, sans sa Réutilisation, seulement ceux inscrits le jour du cours. Ces cases se jugent à la lecture : un
 * retrait masque une vidéo déjà faite. Un apprenant ne reçoit la parole pendant l'enregistrement qu'avec sa Captation et
 * sa Diffusion (lms#1922) ; ses retraits ultérieurs comptent alors comme ceux de l'enseignant.
 *
 * La gestion (coordinateur, admin) n'a AUCUNE phrase de conséquence : aucune règle livrée ne lit ses cases
 * (lms_backend#1926).
 *
 * Les guillemets français portent une espace insécable de chaque côté (`G`).
 */

export const VISIO_CONSENT_KEYS = Object.freeze({
  CAPTATION: 'captation',
  DIFFUSION: 'diffusion',
  REUTILISATION: 'reutilisation',
})

export const VISIO_CONSENT_FINALITES = Object.freeze([
  {
    key: VISIO_CONSENT_KEYS.CAPTATION,
    label: 'Captation',
    detail: 'Être inclus dans l\'enregistrement de vos séances.',
  },
  {
    key: VISIO_CONSENT_KEYS.DIFFUSION,
    label: 'Diffusion au groupe',
    detail: 'Autoriser la diffusion des enregistrements de vos séances aux participants du cours.',
  },
  {
    key: VISIO_CONSENT_KEYS.REUTILISATION,
    label: 'Réutilisation',
    detail: 'Autoriser la réutilisation des enregistrements de vos séances sur une autre session.',
  },
])

/**
 * Durée de conservation d'un enregistrement, en jours, comptée depuis la fin de l'enregistrement.
 *
 * DETTE TRACÉE (lms_backend#1918) : cette valeur RECOPIE celle du serveur, qu'aucune route ne sert à la fenêtre :
 * `config/recordings.php` (`retention_days`), lue par `recordings:purge` ; `SeanceRecording::toRecordingPayload` l'écrit
 * aussi en dur. La lire de `GET /seances/{id}/recording` journaliserait une lecture d'enregistrement
 * (`visio_recording_read`) à chaque ouverture de la fenêtre. Quand le serveur la servira, elle sera lue de sa réponse.
 */
export const DUREE_DE_CONSERVATION_JOURS = 365

/** Des guillemets français, une espace insécable de chaque côté (#897). */
const G = (texte) => `«\u00a0${texte}\u00a0»`
const BANDEAU = `Un bandeau ${G('Enregistrement en cours')} l'indique alors dans la salle.`
const SUPPRESSION = `Elle est supprimée ${DUREE_DE_CONSERVATION_JOURS} jours après la fin de l'enregistrement.`

/** Le bloc de l'enseignant : seul rôle qui enregistre. `consequences` : la phrase sous la case, par clé. */
export const BLOC_ENSEIGNANT = Object.freeze({
  nom: 'enseignant',
  phrases: Object.freeze([
    `Vous seul pouvez lancer l'enregistrement de vos séances, avec le bouton ${G('Enregistrer le cours')} de la salle. `
      + BANDEAU,
    'La vidéo est ajoutée à votre leçon de cette matière pour cette classe, si vous en avez une seule. Vous, les '
      + "coordinateurs et les administrateurs de l'établissement la revoyez toujours, sans la télécharger. Les "
      + 'apprenants de la classe ne la revoient que si vous avez accordé la Diffusion, une fois la leçon publiée. '
      + SUPPRESSION,
  ]),
  consequences: Object.freeze({
    [VISIO_CONSENT_KEYS.CAPTATION]: "Si vous cochez cette case, vous pourrez lancer l'enregistrement de vos séances. "
      + "Sans elle, l'enregistrement est refusé.",
    [VISIO_CONSENT_KEYS.DIFFUSION]: 'Si vous cochez cette case, les apprenants de la classe revoient vos '
      + 'enregistrements. Sans elle, ils ne les voient pas. Si vous la retirez plus tard, ils ne les voient plus.',
    [VISIO_CONSENT_KEYS.REUTILISATION]: 'Si vous cochez cette case, les apprenants arrivés dans la classe après le '
      + "cours revoient aussi l'enregistrement. Sans elle, seuls les apprenants inscrits le jour du cours le revoient.",
  }),
})

/** Les phrases de tout participant qui n'enregistre pas (apprenant, coordinateur, admin). */
const PHRASES_PARTICIPANT = Object.freeze([
  `Seul l'enseignant de la séance peut lancer un enregistrement. ${BANDEAU}`,
  "S'il enregistre, la vidéo est ajoutée à la leçon du cours. L'enseignant, les coordinateurs et les administrateurs "
    + "de l'établissement peuvent la revoir, sans la télécharger. Les apprenants de la classe ne la revoient que si "
    + `l'enseignant a accordé la Diffusion, une fois la leçon publiée. ${SUPPRESSION}`,
])

/** Le bloc de l'apprenant (#897) : chaque case dit ce qu'elle fait pour lui (l'apprenant entendu, lms#1922). */
export const BLOC_APPRENANT = Object.freeze({
  nom: 'apprenant',
  phrases: PHRASES_PARTICIPANT,
  consequences: Object.freeze({
    [VISIO_CONSENT_KEYS.CAPTATION]: "Si vous cochez cette case et la Diffusion, l'enseignant peut vous donner la "
      + "parole pendant un enregistrement, et votre voix y est alors enregistrée. Sans l'une des deux, il ne peut pas "
      + 'vous la donner.',
    [VISIO_CONSENT_KEYS.DIFFUSION]: 'Si vous avez parlé pendant un enregistrement, retirer cette case le masque '
      + 'aussitôt aux apprenants de la classe.',
    [VISIO_CONSENT_KEYS.REUTILISATION]: "Si vous avez parlé pendant un enregistrement, sans cette case il n'est pas "
      + 'montré aux apprenants arrivés dans la classe après le cours.',
  }),
})

/**
 * Le bloc de la gestion (coordinateur, admin) — lms_backend#1926 : sa Captation décide de son rôle dans la salle. Sans
 * elle, le serveur la fait simple participant, et la modération des micros la coupe pendant l'enregistrement comme un
 * apprenant. Phrase validée par la superviseure.
 */
export const BLOC_GESTION = Object.freeze({
  nom: 'gestion',
  phrases: PHRASES_PARTICIPANT,
  consequences: Object.freeze({
    [VISIO_CONSENT_KEYS.CAPTATION]: "Sans la Captation, votre micro est coupé pendant l'enregistrement et vous ne "
      + 'pouvez pas modérer la salle.',
  }),
})

/** Le bloc de tout autre rôle : aucune conséquence, aucune règle ne lit ses cases. */
export const BLOC_PARTICIPANT = Object.freeze({
  nom: 'participant',
  phrases: PHRASES_PARTICIPANT,
  consequences: Object.freeze({}),
})

/**
 * La portée du choix, selon que le rôle a un écran Paramètres pour le retirer (apprenant, enseignant, et la gestion
 * depuis #899 : `aUnEcranDeConsentement`) ou non.
 */
export const PORTEE_RETRAIT_PARAMETRES =
  'Votre choix vaut pour toutes vos séances, jusqu\'à ce que vous le retiriez dans Paramètres.'
export const PORTEE_RETRAIT_ICI = 'Votre choix vaut pour toutes vos séances, jusqu\'à ce que vous le modifiiez ici.'

export function emptyConsent() {
  return {
    [VISIO_CONSENT_KEYS.CAPTATION]: false,
    [VISIO_CONSENT_KEYS.DIFFUSION]: false,
    [VISIO_CONSENT_KEYS.REUTILISATION]: false,
  }
}

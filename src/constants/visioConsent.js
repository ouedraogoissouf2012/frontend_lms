/**
 * Finalités de consentement visio (#333), et ce que la fenêtre « Rejoindre le cours » en dit à chaque rôle (#859).
 *
 * Trois clés distinctes : accepter d'être filmé pour le groupe n'est pas accepter la réutilisation sur une autre
 * session. Le consentement porte sur le COMPTE, pour toutes ses séances, jusqu'à son retrait (backend
 * `VisioConsentService` : dépôt sans séance, `seance_id` nul).
 *
 * ## Chaque phrase est adossée au serveur (#859)
 *
 * Seul l'enseignant propriétaire de la séance lance l'enregistrement, et seulement si SA case Captation est cochée
 * (`SeanceRecordingAccessService::canControl`, `SeanceRecordingControlService::start`). La vidéo devient un chapitre de
 * la leçon de même matière et même classe (`SeanceRecordingAttachmentResolver`), lu par la gestion de l'établissement,
 * l'enseignant auteur et les apprenants de la classe une fois la leçon publiée (`ChapterReadGate`), sans
 * téléchargement (`allow_download` faux), puis purgée après la durée de conservation (`recordings:purge`).
 *
 * ## Ce que la fenêtre ne dit PAS, délibérément
 *
 * Diffusion, Réutilisation, et la Captation d'un participant qui n'enregistre pas, sont déposées mais aucune règle du
 * serveur ne les lit encore. Le user a décidé que le serveur les fera appliquer (lms_backend#1917) : en attendant,
 * leurs cases gardent leur libellé et leur détail, sans aucune phrase de conséquence — ni promesse, ni « sans effet ».
 * L'ancienne politique (« les vignettes et les micros des apprenants ne sont pas captés ») est retirée : aucun code ne
 * l'impose à l'enregistreur.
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

const BANDEAU = 'Un bandeau « Enregistrement en cours » l\'indique alors dans la salle.'
const SUPPRESSION = `Elle est supprimée ${DUREE_DE_CONSERVATION_JOURS} jours après la fin de l'enregistrement.`

/** Le bloc de l'enseignant : seul rôle qui enregistre. `consequences` : la phrase sous la case, par clé. */
export const BLOC_ENSEIGNANT = Object.freeze({
  nom: 'enseignant',
  phrases: Object.freeze([
    'Vous seul pouvez lancer l\'enregistrement de vos séances, avec le bouton « Enregistrer le cours » de la salle. '
      + BANDEAU,
    'La vidéo est ajoutée à votre leçon de cette matière pour cette classe, si vous en avez une seule. Vous, les '
      + 'coordinateurs et les administrateurs de l\'établissement, ainsi que les apprenants de la classe une fois la '
      + `leçon publiée, pouvez la revoir, sans la télécharger. ${SUPPRESSION}`,
  ]),
  consequences: Object.freeze({
    [VISIO_CONSENT_KEYS.CAPTATION]: 'Si vous cochez cette case, vous pourrez lancer l\'enregistrement de vos séances. '
      + 'Sans elle, l\'enregistrement est refusé.',
  }),
})

/** Le bloc de tout autre participant (apprenant, coordinateur, admin) : il n'enregistre pas. */
export const BLOC_PARTICIPANT = Object.freeze({
  nom: 'participant',
  phrases: Object.freeze([
    `Seul l'enseignant de la séance peut lancer un enregistrement. ${BANDEAU}`,
    'S\'il enregistre, la vidéo est ajoutée à la leçon du cours. Les apprenants de la classe une fois la leçon '
      + 'publiée, l\'enseignant, les coordinateurs et les administrateurs de l\'établissement peuvent la revoir, sans '
      + `la télécharger. ${SUPPRESSION}`,
  ]),
  consequences: Object.freeze({}),
})

/** La portée du choix, selon que le rôle a un écran Paramètres pour le retirer (apprenant, enseignant) ou non. */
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

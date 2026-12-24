/**
 * #897 — ce que le MODÉRATEUR lit dans la salle pendant l'enregistrement. Chaque phrase est adossée à une règle livrée
 * par lms_backend#1917 :
 * - les consignes : la politique servie par `GET …/recording` (`data.politique.pendant_l_enregistrement`, lms#1924) ;
 * - « Donner la parole » : `POST …/recording/intervenants` (lms#1922), qui refuse un apprenant sans Captation ou sans
 *   Diffusion (422), hors de la visio (422), ou hors enregistrement (409).
 *
 * LIMITE DÉCLARÉE (lms_backend#1925) : le LMS ne relie pas encore un compte à un participant Jitsi. La parole est
 * consignée par le serveur ; le micro s'active à la main dans la liste des participants de la salle.
 */

export const CONSIGNE_MICROS_ET_CAMERAS = "Micros et caméras des apprenants coupés pendant l'enregistrement."
export const CONSIGNE_MICROS = "Micros des apprenants coupés pendant l'enregistrement."
export const CONSIGNE_CAMERAS = "Caméras des apprenants coupées pendant l'enregistrement."
export const CONSIGNE_SUIVI = "L'enregistrement suit votre vue et votre partage d'écran."

export const TITRE_PAROLE = 'Donner la parole'
export const SANS_CONSENTEMENT = "N'a pas accordé la Captation et la Diffusion."
export const AUCUN_APPRENANT = "Aucun apprenant n'est connecté à la salle."
export const PAROLE_DONNEE = 'Parole donnée. Activez son micro dans la liste des participants de la salle.'

/** Le motif d'un refus du serveur (`reason`), dit en français ; tout autre refus prend le message par défaut. */
export const REFUS_DE_PAROLE = Object.freeze({
  captation_absente: "Cet apprenant n'a pas accordé la Captation : il ne peut pas recevoir la parole.",
  diffusion_absente: "Cet apprenant n'a pas accordé la Diffusion : il ne peut pas recevoir la parole.",
  hors_de_la_visio: "Cet apprenant n'est plus dans la salle.",
  aucun_enregistrement_en_cours: "Aucun enregistrement n'est en cours.",
})
export const PAROLE_NON_DONNEE = "La parole n'a pas pu être donnée."

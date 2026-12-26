/**
 * #859 — quel bloc de consentement la fenêtre « Rejoindre le cours » montre à un utilisateur.
 *
 * L'enseignant est le SEUL rôle qui enregistre : la route `recording/start` exige `visio.enregistrements`, que seul le
 * rôle Enseignant porte (backend `PermissionsDuRole`), et le service exige en plus `isTeacher()`. Il lit donc son bloc ;
 * l'apprenant lit le sien, où chaque case dit ce qu'elle fait pour lui (#897, l'apprenant entendu) ; la gestion lit le
 * sien, où la Captation dit qu'elle décide de son rôle dans la salle (lms_backend#1926) ; tout autre rôle lit celui du
 * participant, sans conséquence.
 *
 * Le retrait du choix (#899, lms_backend#1918 point 4) : chaque rôle d'un établissement a l'écran « Consentement
 * visio » dans ses Paramètres — l'apprenant, l'enseignant, et la gestion (coordinateur, admin). La fenêtre les y
 * renvoie. Le supradmin ne l'a pas : sans établissement, il n'entre dans aucune visio et le serveur refuserait son dépôt
 * (`VisioConsentService::record`, 422). Un rôle inconnu ne l'a pas non plus (refus par défaut) : la fenêtre lui dit
 * alors de modifier son choix ici.
 */
import { hasRole, ROLES } from '@/constants/roles'
import {
  BLOC_APPRENANT, BLOC_ENSEIGNANT, BLOC_GESTION, BLOC_PARTICIPANT, PORTEE_RETRAIT_ICI, PORTEE_RETRAIT_PARAMETRES,
} from '@/constants/visioConsent'

/** Les rôles dont les Paramètres montent l'écran « Consentement visio » (#899). */
export const ROLES_AVEC_ECRAN_DE_CONSENTEMENT = Object.freeze([
  ROLES.ETUDIANT, ROLES.ENSEIGNANT, ROLES.COORDINATEUR, ROLES.ADMIN,
])

/**
 * L'utilisateur a-t-il l'écran « Consentement visio » dans ses Paramètres ? Règle UNIQUE : les Paramètres de la gestion
 * la lisent pour monter l'écran, la fenêtre pour dire où retirer le choix.
 * @param {Object|string|null} utilisateur
 * @returns {boolean}
 */
export function aUnEcranDeConsentement(utilisateur) {
  return hasRole(utilisateur, ROLES_AVEC_ECRAN_DE_CONSENTEMENT)
}

/**
 * @param {Object|string|null} utilisateur
 * @returns {{ nom: string, phrases: readonly string[], consequences: Readonly<Record<string, string>>, portee: string }}
 */
export function blocDeConsentement(utilisateur) {
  const bloc = blocDuRole(utilisateur)
  const portee = aUnEcranDeConsentement(utilisateur) ? PORTEE_RETRAIT_PARAMETRES : PORTEE_RETRAIT_ICI
  return { ...bloc, portee }
}

function blocDuRole(utilisateur) {
  if (hasRole(utilisateur, ROLES.ENSEIGNANT)) return BLOC_ENSEIGNANT
  if (estGestion(utilisateur)) return BLOC_GESTION
  return hasRole(utilisateur, ROLES.ETUDIANT) ? BLOC_APPRENANT : BLOC_PARTICIPANT
}

/**
 * lms_backend#1926 — la gestion de l'établissement (coordinateur, admin) : sa Captation décide de son rôle dans la salle,
 * lu par le serveur à l'entrée. Règle UNIQUE : le bloc de la fenêtre et le nouveau `join` de VisioRoom la lisent.
 * @param {Object|string|null} utilisateur
 * @returns {boolean}
 */
export function estGestion(utilisateur) {
  return hasRole(utilisateur, [ROLES.COORDINATEUR, ROLES.ADMIN])
}

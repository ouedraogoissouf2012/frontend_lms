/**
 * #859 — quel bloc de consentement la fenêtre « Rejoindre le cours » montre à un utilisateur.
 *
 * L'enseignant est le SEUL rôle qui enregistre : la route `recording/start` exige `visio.enregistrements`, que seul le
 * rôle Enseignant porte (backend `PermissionsDuRole`), et le service exige en plus `isTeacher()`. Il lit donc son bloc ;
 * l'apprenant lit le sien, où chaque case dit ce qu'elle fait pour lui (#897, l'apprenant entendu) ; la gestion et tout
 * autre rôle lisent celui du participant, sans conséquence (aucune règle ne lit leurs cases, lms_backend#1926).
 *
 * Le retrait du choix : l'apprenant et l'enseignant ont l'écran « Consentement visio » dans leurs Paramètres ; le
 * coordinateur et l'admin n'en ont pas (lms_backend#1918) — leur choix se modifie dans cette fenêtre même.
 */
import { hasRole, ROLES } from '@/constants/roles'
import {
  BLOC_APPRENANT, BLOC_ENSEIGNANT, BLOC_PARTICIPANT, PORTEE_RETRAIT_ICI, PORTEE_RETRAIT_PARAMETRES,
} from '@/constants/visioConsent'

/**
 * @param {Object|string|null} utilisateur
 * @returns {{ nom: string, phrases: readonly string[], consequences: Readonly<Record<string, string>>, portee: string }}
 */
export function blocDeConsentement(utilisateur) {
  const bloc = blocDuRole(utilisateur)
  const portee = hasRole(utilisateur, [ROLES.ENSEIGNANT, ROLES.ETUDIANT]) ? PORTEE_RETRAIT_PARAMETRES : PORTEE_RETRAIT_ICI
  return { ...bloc, portee }
}

function blocDuRole(utilisateur) {
  if (hasRole(utilisateur, ROLES.ENSEIGNANT)) return BLOC_ENSEIGNANT
  return hasRole(utilisateur, ROLES.ETUDIANT) ? BLOC_APPRENANT : BLOC_PARTICIPANT
}

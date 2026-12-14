/**
 * #796 (remarque n° 12) — qui peut terminer une séance en quittant sa salle, et ce qui suit un départ seul.
 */
import { hasRole, ROLES } from '@/constants/roles'

/**
 * La fermeture automatique du serveur (`AutoCloseEmptySeances`), en minutes.
 *
 * DETTE TRACÉE (lms_backend#1906) : ces seuils RECOPIENT ceux du serveur, qu'aucune route ne sert :
 * - `enseignantParti` : `TeacherDisconnectionRule::TEACHER_DISCONNECT_THRESHOLD` ;
 * - `tousPartis` : `AllParticipantsDisconnectedRule::ALL_DISCONNECT_THRESHOLD` ;
 * - `frequence` : le passage du job, `routes/console.php` (`everyFiveMinutes`).
 * Quand le serveur les servira (#1906), cette constante sera lue de sa réponse, et retirée d'ici.
 */
export const FERMETURE_AUTOMATIQUE = Object.freeze({ enseignantParti: 5, tousPartis: 10, frequence: 5 })

/**
 * Vrai pour le rôle qui peut terminer la séance pour tous : `end-visio` exige `visio.animer` (enseignant et
 * coordinateur). L'élève et l'admin quittent sans choix.
 * @param {Object|string|null} utilisateur
 */
export function peutTerminerLaSeance(utilisateur) {
  return hasRole(utilisateur, [ROLES.ENSEIGNANT, ROLES.COORDINATEUR])
}

/**
 * Ce qui suit un départ seul, dit à celui qui part. La règle « enseignant parti » ne lit que le rôle Enseignant : pour le
 * coordinateur, la séance se ferme quand tous les participants l'ont quittée. La fourchette ajoute le passage du job.
 * @param {Object|string|null} utilisateur
 */
export function explicationDuDepart(utilisateur) {
  const { enseignantParti, tousPartis, frequence } = FERMETURE_AUTOMATIQUE
  if (hasRole(utilisateur, ROLES.ENSEIGNANT)) {
    return 'Si vous quittez seulement, la séance continue sans vous. Si vous ne revenez pas, elle se terminera '
      + `automatiquement ${enseignantParti} à ${enseignantParti + frequence} minutes après votre départ.`
  }
  return 'Si vous quittez seulement, la séance continue. Elle se terminera automatiquement '
    + `${tousPartis} à ${tousPartis + frequence} minutes après le départ du dernier participant.`
}

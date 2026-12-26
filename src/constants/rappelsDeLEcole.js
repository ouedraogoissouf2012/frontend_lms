import { hasRole, ROLES } from '@/constants/roles'

/**
 * Les réglages des rappels de séance d'une école et son fuseau horaire (lms_backend#1936, R4 ; décisions P3, P6, P7
 * et P10 de la maquette validée le 25/12). Les listes sont FERMÉES et recopient celles du serveur
 * (`ReglagesDesRappels::PREMIERS` et `SECONDS`, `FuseauHoraire`) : le serveur refuse toute autre valeur (422).
 * Les libellés sont ceux de la maquette.
 */

/** Le premier rappel, en minutes avant le début de la séance (0 : aucun). */
export const PREMIERS_RAPPELS = Object.freeze([
  Object.freeze({ minutes: 2880, libelle: '48 h avant' }),
  Object.freeze({ minutes: 1440, libelle: 'La veille, 24 h avant' }),
  Object.freeze({ minutes: 720, libelle: '12 h avant' }),
  Object.freeze({ minutes: 0, libelle: 'Aucun' }),
])

/** Le second rappel, en minutes avant le début de la séance (0 : aucun). */
export const SECONDS_RAPPELS = Object.freeze([
  Object.freeze({ minutes: 60, libelle: '1 h avant' }),
  Object.freeze({ minutes: 30, libelle: '30 min avant' }),
  Object.freeze({ minutes: 15, libelle: '15 min avant, à l’ouverture de la salle' }),
  Object.freeze({ minutes: 0, libelle: 'Aucun' }),
])

/** Les fuseaux horaires proposés : `zone` est la valeur du serveur, `heure` le nom de l'heure dans l'aperçu. */
export const FUSEAUX = Object.freeze([
  Object.freeze({
    zone: 'Africa/Abidjan',
    libelle: 'GMT · Abidjan, Dakar, Ouagadougou, Bamako, Conakry, Lomé',
    heure: 'heure d’Abidjan (GMT)',
  }),
  Object.freeze({
    zone: 'Africa/Lagos',
    libelle: 'GMT+1 · Cotonou, Niamey, Douala, Libreville, Kinshasa',
    heure: 'heure de Cotonou (GMT+1)',
  }),
])

/** Les oui/non de la section `rappels`, tels que le serveur les nomme (`actifs` : les rappels de l'école). */
export const OUI_NON_DES_RAPPELS = Object.freeze(['actifs', 'apprenants', 'enseignant', 'facultatives'])

/**
 * Qui voit la carte : la gestion d'une école, comme la lecture du serveur (`pilotage.consulter`, coordinateur et
 * administration). Le supradmin n'a pas d'école : le serveur le refuse (`etablissement.requis`).
 * @param {Object|string|null} utilisateur
 */
export function voitLesReglagesDeLEcole(utilisateur) {
  return hasRole(utilisateur, [ROLES.COORDINATEUR, ROLES.ADMIN])
}

/**
 * Qui les règle : l'administration de l'école seule (`rappels.reglages`, `ecole.fuseau`) ; le coordinateur consulte.
 * @param {Object|string|null} utilisateur
 */
export function regleLesReglagesDeLEcole(utilisateur) {
  return hasRole(utilisateur, [ROLES.ADMIN, ROLES.COORDINATEUR])
}

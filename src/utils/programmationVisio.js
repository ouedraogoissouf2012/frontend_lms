/**
 * VIS02 / VIS04 (#871-b, recette du 22/12) : ce que la confirmation « Programmer en visio » montre de la séance.
 * Fonction PURE, sur la carte de la séance (`SeanceCalendarProjection`) : son `enseignant` est son responsable, à
 * défaut son auteur (SeanceIdentite, lms#1908).
 *
 * Qui pourra démarrer : le responsable, ou un coordinateur. `visio.animer` n'est qu'à l'enseignement
 * (PermissionsDuRole : enseignant, coordinateur) ; un coordinateur gère toute séance de son école, un enseignant la
 * sienne (VisioActorAuthorization::canManage). L'admin programme, il ne démarre pas.
 *
 * #871-d (VIS04) : un responsable dont le compte attend son activation (`enseignant.activation_en_attente === true`,
 * lms_backend#1950, lu par invitationDuResponsable) ne peut pas encore se connecter. La confirmation le dit à côté de
 * son nom, et qu'un coordinateur pourra démarrer, lui dès l'activation de son compte.
 */
import { formatDateLong, formatTime } from '@/utils/formatters'
import { finEstimee } from '@/utils/seanceStatut'
import { VALEUR_ABSENTE } from '@/constants/valeursAbsentes'
import { invitationDuResponsable } from '@/utils/invitationDuResponsable'

const COORDINATEUR = 'coordinateur de l’école'

const texte = (valeur) => (typeof valeur === 'string' && valeur.trim() !== '' ? valeur.trim() : null)

function seanceLisible(seance) {
  const titre = texte(seance?.titre) ?? 'Sans titre'
  const matiere = texte(seance?.matiere?.nom)
  return matiere ? `${titre} (${matiere})` : titre
}

function creneauLisible(seance) {
  const debut = seance?.date_debut ?? seance?.programmation?.heure_debut
  const fin = seance?.date_fin ?? seance?.programmation?.heure_fin
  const jour = formatDateLong(debut, { fallback: VALEUR_ABSENTE.dateNonFixee })
  if (jour === VALEUR_ABSENTE.dateNonFixee) return jour
  const heures = `${formatTime(debut, { fallback: VALEUR_ABSENTE.heureNonFixee })} – ${formatTime(fin, { fallback: VALEUR_ABSENTE.heureNonFixee })}`
  return `${jour}, ${heures}${finEstimee(seance) ? ' (fin estimée)' : ''}`
}

/** Le responsable, et qui pourra démarrer : sans responsable, un coordinateur ; en attente, lui dès son activation. */
function responsableEtDemarrage(seance) {
  const responsable = texte(seance?.enseignant?.nom)
  if (!responsable) return { responsable: 'Aucun : la séance reste à la gestion', demarrage: `Un ${COORDINATEUR}` }
  const invitation = invitationDuResponsable(seance.enseignant)
  if (invitation) {
    return {
      responsable: `${responsable} · ${invitation.libelle}`,
      demarrage: `Un ${COORDINATEUR} ; ${responsable} dès l’activation de son compte`,
    }
  }
  return { responsable, demarrage: `${responsable}, ou un ${COORDINATEUR}` }
}

/**
 * @param {Object} seance la carte de la séance
 * @returns {Array<{ libelle: string, valeur: string }>} dans l'ordre d'affichage
 */
export function detailsDeProgrammation(seance) {
  const { responsable, demarrage } = responsableEtDemarrage(seance)
  return [
    { libelle: 'Séance', valeur: seanceLisible(seance) },
    { libelle: 'Classe', valeur: texte(seance?.classe?.nom) ?? 'Sans classe' },
    { libelle: 'Créneau', valeur: creneauLisible(seance) },
    { libelle: 'Enseignant responsable', valeur: responsable },
    { libelle: 'Pourra démarrer la visio', valeur: demarrage },
  ]
}

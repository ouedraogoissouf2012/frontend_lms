/**
 * VIS02 / VIS04 (#871-b, recette du 22/12) : ce que la confirmation « Programmer en visio » montre de la séance.
 * Fonction PURE, sur la carte de la séance (`SeanceCalendarProjection`) : son `enseignant` est son responsable, à
 * défaut son auteur (SeanceIdentite, lms#1908).
 *
 * Qui pourra démarrer : le responsable, ou un coordinateur. `visio.animer` n'est qu'à l'enseignement
 * (PermissionsDuRole : enseignant, coordinateur) ; un coordinateur gère toute séance de son école, un enseignant la
 * sienne (VisioActorAuthorization::canManage). L'admin programme, il ne démarre pas.
 *
 * L'état de l'invitation du responsable n'est rendu par aucune ressource (lms_backend#1941, point 2) : rien n'en est dit.
 */
import { formatDateLong, formatTime } from '@/utils/formatters'
import { finEstimee } from '@/utils/seanceStatut'
import { VALEUR_ABSENTE } from '@/constants/valeursAbsentes'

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

/**
 * @param {Object} seance la carte de la séance
 * @returns {Array<{ libelle: string, valeur: string }>} dans l'ordre d'affichage
 */
export function detailsDeProgrammation(seance) {
  const responsable = texte(seance?.enseignant?.nom)
  return [
    { libelle: 'Séance', valeur: seanceLisible(seance) },
    { libelle: 'Classe', valeur: texte(seance?.classe?.nom) ?? 'Sans classe' },
    { libelle: 'Créneau', valeur: creneauLisible(seance) },
    { libelle: 'Enseignant responsable', valeur: responsable ?? 'Aucun : la séance reste à la gestion' },
    {
      libelle: 'Pourra démarrer la visio',
      valeur: responsable ? `${responsable}, ou un ${COORDINATEUR}` : `Un ${COORDINATEUR}`,
    },
  ]
}

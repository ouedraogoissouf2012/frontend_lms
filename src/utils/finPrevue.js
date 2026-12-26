/**
 * SEA07 (#871-b, recette du 22/12) : la fin d'une séance, dite à l'heure, dans les formulaires de création et de
 * modification. « Fin prévue à 12 h (durée 2 h) » remplace l'opération « début + 2 h » que l'utilisateur devait faire.
 * Fonction PURE : elle lit les deux champs `datetime-local` (heure locale), elle ne valide rien (l'erreur du champ
 * « Fin » le fait, `erreursTitreEtDebut`).
 */
import { formatDateLong } from '@/utils/formatters'
import { dureeLisible } from '@/constants/heures'

/**
 * La durée retenue quand la fin n'est pas saisie. Miroir de `SeanceCalendarProjection::DUREE_SUPPOSEE_HEURES` (lms) :
 * le serveur estime la fin à début + 2 h, et la carte de la séance dit « fin estimée ».
 */
export const DUREE_ESTIMEE_MINUTES = 120

const MINUTE_MS = 60 * 1000

/** @param {string|undefined} saisie @returns {?Date} */
function lire(saisie) {
  if (typeof saisie !== 'string' || saisie === '') return null
  const date = new Date(saisie)
  return Number.isNaN(date.getTime()) ? null : date
}

/** « 12 h », « 10 h 30 ». @param {Date} date */
function heureLisible(date) {
  const minutes = date.getMinutes()
  return minutes === 0 ? `${date.getHours()} h` : `${date.getHours()} h ${String(minutes).padStart(2, '0')}`
}

const memeJour = (a, b) => a.toDateString() === b.toDateString()

/**
 * @param {{ debut?: string, fin?: string }} form les valeurs des champs « Début » et « Fin » (AAAA-MM-JJTHH:MM)
 * @returns {?string} la phrase à afficher ; `null` si la fin saisie est illisible ou ne suit pas le début.
 */
export function texteFinPrevue({ debut, fin } = {}) {
  const depart = lire(debut)
  if (depart === null) return `Sans fin saisie, la séance durera ${dureeLisible(DUREE_ESTIMEE_MINUTES)}.`

  const saisie = fin ? lire(fin) : null
  if (fin && (saisie === null || saisie <= depart)) return null

  const arrivee = saisie ?? new Date(depart.getTime() + (DUREE_ESTIMEE_MINUTES + 60) * MINUTE_MS)
  const quand = memeJour(depart, arrivee) ? `à ${heureLisible(arrivee)}` : `le ${formatDateLong(arrivee)} à ${heureLisible(arrivee)}`
  const duree = dureeLisible((arrivee.getTime() - depart.getTime()) / MINUTE_MS)
  const phrase = `Fin prévue ${quand} (durée ${duree}).`
  return saisie === null ? `${phrase} Saisissez une fin pour la changer.` : phrase
}

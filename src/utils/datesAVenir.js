import { formatDateLong } from '@/utils/formatters'

/**
 * #871 (SEA03, VIS01) — la fenêtre des listes de séances, telle que le serveur la LIT : d'aujourd'hui à aujourd'hui
 * + N jours (`days`), jamais en arrière (lms_backend LocalSeancesListReader, SeancesListQueryService). Les choix le
 * disent ; « Aujourd'hui » vaut 0 jour (aujourd'hui seulement).
 */
const choixDesDates = (jours) => Object.freeze([
  Object.freeze({ valeur: '0', libelle: 'Aujourd’hui' }),
  ...jours.map((n) => Object.freeze({ valeur: String(n), libelle: `À venir : ${n} prochains jours` })),
])

/** Les choix de « Dates des séances » (Séances de la gestion et du coordinateur). */
export const DATES_DES_SEANCES = choixDesDates([7, 14, 30, 60, 90])

/** Les choix des dates de « Visioconférences ». */
export const DATES_DES_VISIOS = choixDesDates([7, 14, 30])

const JOUR = /^(\d{4})-(\d{2})-(\d{2})$/

/** « AAAA-MM-JJ » → ce jour à minuit LOCAL (jamais en UTC, qui le décalerait d'un jour à l'ouest de Greenwich). */
function jourLocal(texte) {
  const m = JOUR.exec(typeof texte === 'string' ? texte : '')
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/**
 * La phrase des bornes que le serveur a lues (`meta.date_debut`, `meta.date_fin`), ou null sans elles : rien n'est
 * déduit du choix.
 * @param {?{ date_debut?: string, date_fin?: string }} bornes
 * @param {string} quoi « Séances », « Visios »
 */
export function phraseDesBornes(bornes, quoi) {
  const debut = jourLocal(bornes?.date_debut)
  const fin = jourLocal(bornes?.date_fin)
  if (!debut || !fin) return null
  const [du, au] = [formatDateLong(debut), formatDateLong(fin)]
  return du === au ? `${quoi} du jour : ${du}` : `${quoi} du ${du} au ${au}`
}

/**
 * Les bornes d'une réponse de `GET /lms/seances/upcoming`, telles quelles, ou null.
 * @param {?{ meta?: { date_debut?: string, date_fin?: string } }} reponse
 */
export function bornesDeLaReponse(reponse) {
  const meta = reponse?.meta
  return typeof meta?.date_debut === 'string' && typeof meta?.date_fin === 'string'
    ? { date_debut: meta.date_debut, date_fin: meta.date_fin }
    : null
}

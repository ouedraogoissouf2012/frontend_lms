/**
 * #785 — les dates d'une période, telles que la carte les dit : libellées et en français (« Cours : du 14 décembre
 * 2026 au 30 juin 2027 »), plus jamais au format technique (« 2027-02-01 → — »).
 *
 * Le serveur rend chaque date en `YYYY-MM-DD` (PeriodeEnVue, toDateString) : un JOUR, sans heure ni fuseau. Il est lu
 * par ses parties. `new Date('2027-02-01')` le lirait en minuit UTC, et à l'ouest de Greenwich l'écran afficherait la
 * veille (datesDeLaPeriode785 le fige en America/Los_Angeles).
 */

const MOIS = Object.freeze([
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
])

/**
 * Le jour d'une date du serveur, ou null si elle n'en est pas une (rien n'est inventé).
 * @returns {{ an: number, mois: number, jour: number } | null}
 */
function lire(valeur) {
  const parties = typeof valeur === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(valeur) : null
  if (!parties) return null
  const [an, mois, jour] = parties.slice(1).map(Number)
  // Un 30 février passerait la forme : le calendrier, calculé en UTC (aucun fuseau), le refuse.
  const controle = new Date(Date.UTC(an, mois - 1, jour))
  if (controle.getUTCFullYear() !== an || controle.getUTCMonth() !== mois - 1 || controle.getUTCDate() !== jour) return null
  return { an, mois, jour }
}

const jour = (d) => (d.jour === 1 ? '1er' : String(d.jour))
const complete = (d) => `${jour(d)} ${MOIS[d.mois - 1]} ${d.an}`

/** « 1er février 2027 », ou '' pour une date absente ou illisible. */
export function dateLisible(valeur) {
  const d = lire(valeur)
  return d ? complete(d) : ''
}

/**
 * Deux bornes, dans la forme la plus courte qui reste juste : « du 12 au 13 décembre 2026 », « du 30 novembre au
 * 2 décembre 2026 », « du 14 décembre 2026 au 30 juin 2027 », « le 12 décembre 2026 », « à partir du … »,
 * « jusqu’au … », ou '' sans aucune borne.
 */
export function intervalleLisible(debut, fin) {
  const d = lire(debut)
  const f = lire(fin)
  if (d && f) {
    if (d.an === f.an && d.mois === f.mois && d.jour === f.jour) return `le ${complete(d)}`
    if (d.an === f.an && d.mois === f.mois) return `du ${jour(d)} au ${complete(f)}`
    if (d.an === f.an) return `du ${jour(d)} ${MOIS[d.mois - 1]} au ${complete(f)}`
    return `du ${complete(d)} au ${complete(f)}`
  }
  if (d) return `à partir du ${complete(d)}`
  if (f) return `jusqu’au ${complete(f)}`
  return ''
}

/**
 * Ce que la carte dit des dates, dans l'ordre de la période ; une ligne sans date n'est pas écrite.
 * @param {{ enrollment_opens_at?: string|null, enrollment_closes_at?: string|null, starts_on?: string|null,
 *   ends_on?: string|null, certificate_available_at?: string|null }} periode
 * @returns {{ cle: 'inscriptions'|'cours'|'attestation', texte: string }[]}
 */
export function lignesDesDates(periode) {
  const lignes = [
    ['inscriptions', 'Inscriptions', intervalleLisible(periode?.enrollment_opens_at, periode?.enrollment_closes_at)],
    ['cours', 'Cours', intervalleLisible(periode?.starts_on, periode?.ends_on)],
    ['attestation', 'Attestation', dateLisible(periode?.certificate_available_at)],
  ]
  return lignes.filter(([, , valeur]) => valeur).map(([cle, libelle, valeur]) => ({ cle, texte: `${libelle} : ${valeur}` }))
}

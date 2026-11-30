/**
 * Les crochets de style STABLES de FullCalendar 7 (#628) : ses options `…Class`.
 *
 * En v7, les classes du DOM du calendrier sont hachées ; les cellules, l'en-tête des jours ou le trait « maintenant »
 * ne se visent plus par un sélecteur `.fc-*`. v7 laisse en revanche chaque partie recevoir NOS classes, par option.
 * Une option de classe n'accepte qu'une CHAÎNE (ou une valeur fausse) : un tableau serait refusé en silence
 * (`refineClassName` de v7 avertit et rend `''`).
 */

/** Le trait de l'heure courante (vue semaine / jour). */
export const LIGNE_MAINTENANT = 'lms-ligne-maintenant'

/**
 * L'apparence commune des grilles de l'agenda et du calendrier de l'année (#740) : en-tête des jours, jour courant,
 * jour hors du mois, que CalendarView.vue peint. En v6, ses sélecteurs `.fc-*` visaient TOUTE grille rendue en son
 * sein ; en v7, chaque calendrier doit recevoir ces crochets par ses options.
 */
export const APPARENCE_DE_LA_GRILLE = Object.freeze({
  dayHeaderClass: 'lms-entete-agenda',
  dayHeaderInnerClass: 'lms-entete-agenda-texte',
  dayCellClass: classeDeCellule,
  dayCellTopInnerClass: classeDuNumero,
})

/**
 * #678 : la marque d'un jour fermé (vacances, fermeture), posée par l'événement lui-même. v7 ne lit plus
 * `classNames` : la marque passe par `className`, une CHAÎNE.
 */
export const JOUR_FERME = 'jour-ferme'

const estJourFerme = (event) => (event?.className ?? '').split(' ').includes(JOUR_FERME)

/**
 * La classe d'un événement de FOND (option `backgroundEventClass`) : celle d'un jour fermé, que `joursFermes.css`
 * teinte. Seul le fond est visé, comme en v6 (`.fc-bg-event.jour-ferme`) : un événement ordinaire marqué
 * `jour-ferme` (le calendrier de l'année) ne change pas d'aspect.
 * @param {{ event?: { className?: string } }} info - les `EventDisplayInfo` de v7
 * @returns {string}
 */
export function classeDuFond({ event } = {}) {
  return estJourFerme(event) ? 'jour-ferme-fond' : ''
}

/**
 * La classe du TITRE d'un événement de fond (option `backgroundEventTitleClass`) : celui d'un jour fermé.
 * @param {{ event?: { className?: string } }} info - les `EventDisplayInfo` de v7
 * @returns {string}
 */
export function classeDuTitreDeFond({ event } = {}) {
  return estJourFerme(event) ? 'jour-ferme-titre' : ''
}

/**
 * La classe d'une cellule de jour : le jour courant, ou un jour hors du mois affiché.
 * @param {{ isToday?: boolean, isOther?: boolean }} cellule - les `DayCellInfo` de v7
 * @returns {string}
 */
export function classeDeCellule({ isToday, isOther } = {}) {
  if (isToday) return 'lms-jour-aujourdhui'
  if (isOther) return 'lms-jour-hors-mois'
  return ''
}

/**
 * La classe du NUMÉRO d'une cellule de jour (option `dayCellTopInnerClass`) : toujours `lms-numero`, plus le jour
 * courant ou le jour hors du mois. v7 la joint aux classes du thème, qui restent.
 * @param {{ isToday?: boolean, isOther?: boolean }} cellule - les `DayCellInfo` de v7
 * @returns {string}
 */
export function classeDuNumero({ isToday, isOther } = {}) {
  return ['lms-numero', isToday && 'lms-numero-aujourdhui', isOther && 'lms-numero-hors-mois'].filter(Boolean).join(' ')
}

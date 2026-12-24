/**
 * #861 — la liste de l'emploi du temps (CalendarCompactAgenda), quand le mois ne tient pas dans l'écran.
 */

/**
 * Toucher un événement de la liste : une SÉANCE ouvre sa fiche (action `ouvrirFiche`, menée par la vue de l'apprenant
 * ou de l'enseignant) ; une évaluation n'a pas d'action ici (`null`) : elle garde sa fenêtre de détail.
 * @param {{ extendedProps?: { eventType?: string, data?: object } }} event
 * @returns {{ type: 'ouvrirFiche', data: object }|null}
 */
export function actionDuToucher(event) {
  const props = event?.extendedProps ?? {}
  return props.eventType === 'seance' ? { type: 'ouvrirFiche', data: props.data } : null
}

/**
 * Les événements du mois de `date` (dont la date de début est lisible), dans l'ordre reçu.
 * @param {Array<{ start: string }>} events
 * @param {Date} date
 */
export function evenementsDuMois(events, date) {
  const debut = new Date(date.getFullYear(), date.getMonth(), 1).getTime()
  const fin = new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime()
  return events.filter((event) => {
    const t = new Date(event.start).getTime()
    return !Number.isNaN(t) && t >= debut && t < fin
  })
}

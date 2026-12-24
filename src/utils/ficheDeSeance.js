/**
 * #861 — la fiche d'une séance, ouverte sur son bloc d'action (« Rejoindre le cours », « Démarrer le cours ») : l'ancre
 * que porte ce bloc (SeanceDetailsVisio) et la route qui la vise (toucher une séance dans la liste de l'emploi du temps).
 */
export const ANCRE_ACTION_VISIO = 'visio'

/** @param {number|string} id */
export const routeVersLAction = (id) => ({ path: `/seances/${id}`, hash: `#${ANCRE_ACTION_VISIO}` })

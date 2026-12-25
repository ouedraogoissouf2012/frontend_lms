/**
 * #883 — quand la fenêtre d'un événement du calendrier se ferme.
 *
 * Une entrée en visio (démarrer, rejoindre) garde la fenêtre ouverte : son attente et son refus se lisent sous le
 * bouton touché (`EventDetailActions`, `useEntreeEnVisio`). Elle ne se ferme que sur une entrée réussie, quand la salle
 * s'ouvre au premier plan. Toute autre action la ferme, comme avant.
 */
const ENTREES_EN_VISIO = Object.freeze(['startVisio', 'joinVisio'])

/** @param {string} type l'action émise par le pied d'événement */
export const fermeLaFenetre = (type) => Boolean(type) || !ENTREES_EN_VISIO.includes(type)

/**
 * La fin d'un vol d'entrée : l'attente vient de tomber. Sans refus, la fenêtre se ferme ; sur un refus, elle reste.
 * @param {string|null} attentePrecedente
 * @param {string|null} attente
 * @param {string|null} erreur
 */
export const fermeApresLEntree = (attentePrecedente, attente, erreur) => Boolean(attentePrecedente) && !attente && !erreur

import api from './api'
import { endpoints } from './endpoints'

/**
 * Les rappels de séance d'un compte, enregistrés sur le SERVEUR (front#914, lms_backend#1936). Avant, les Paramètres
 * les gardaient dans le seul navigateur, et annonçaient « sauvegardé » sans que le serveur en sache rien.
 *
 * Deux portes, la même préférence :
 * - celle du compte connecté (`GET|PUT /lms/notifications/mes-preferences`), dans ses Paramètres ;
 * - le lien signé du courriel, sans connexion (`POST|DELETE /rappels/desabonnement/{compte}?expires=…&signature=…`).
 *   La signature et l'échéance sont renvoyées TELLES QUE le lien les porte : le serveur les vérifie.
 *
 * Chaque appel rend la valeur relue par le serveur (`data.rappels_de_seance`), jamais celle qu'on a demandée.
 */

/** @param {{ data?: { rappels_de_seance?: unknown } }} corps */
function valeurLue(corps) {
  const valeur = corps?.data?.rappels_de_seance
  // Un contrat rompu n'est pas une panne passagère : réessayer ne le réparera pas (estPannePassagere).
  if (typeof valeur !== 'boolean') throw Object.assign(new Error('Réponse du serveur sans préférence de rappel.'), { definitif: true })
  return valeur
}

/** @returns {Promise<boolean>} */
export async function lireMesRappels() {
  return valeurLue(await api.get(endpoints.notifications.mesPreferences))
}

/** @param {boolean} actifs @returns {Promise<boolean>} */
export async function reglerMesRappels(actifs) {
  return valeurLue(await api.put(endpoints.notifications.mesPreferences, { rappels_de_seance: actifs }))
}

/**
 * @param {string|number} compte
 * @param {{ expires: string, signature: string }} lien la requête du lien, telle quelle
 * @returns {Promise<boolean>}
 */
export async function couperParLien(compte, lien) {
  return valeurLue(await api.post(endpoints.notifications.desabonnementDesRappels(compte), null, { params: lien }))
}

/**
 * @param {string|number} compte
 * @param {{ expires: string, signature: string }} lien
 * @returns {Promise<boolean>}
 */
export async function reactiverParLien(compte, lien) {
  return valeurLue(await api.delete(endpoints.notifications.desabonnementDesRappels(compte), { params: lien }))
}

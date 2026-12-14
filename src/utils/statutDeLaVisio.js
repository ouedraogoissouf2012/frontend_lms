/**
 * #794 (remarque n° 11) — l'état de la visio d'une séance, dit en clair. Il remplace l'identifiant technique de la
 * salle (« Salle : lms_b7511a34… »), qui ne voulait rien dire pour l'utilisateur et n'est plus jamais affiché.
 */
const LIBELLES = Object.freeze({
  programmee: 'Visio prête',
  active: 'En cours',
  terminee: 'Terminée',
})

/**
 * @param {?string} statut `visio_status` du serveur (`programmee`, `active`, `terminee`)
 * @returns {?string} le libellé, ou `null` pour un statut inconnu : rien n'est inventé.
 */
export function statutDeLaVisio(statut) {
  return LIBELLES[statut] ?? null
}

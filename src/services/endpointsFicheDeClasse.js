/**
 * Les chemins de la FICHE DE CLASSE (frontend_lms#913, lms_backend#1975), sortis de `endpoints.js` pour la garde de
 * taille (≤300 lignes) ; `endpoints.js` les étale tels quels, et la garde de contrat (scripts/lint-api-contract.mjs)
 * les lit par l'import de la carte.
 *
 * `classe` est l'identifiant de l'ESPACE SOURCE de l'école (local dans une école créée depuis le LMS, KLASSCI dans
 * une école KLASSCI), celui que rend `mesClasses`.
 */
export const endpointsFicheDeClasse = {
  ficheDeClasse: {
    // Les classes de l'apprenant (403 `not_a_student` pour un autre compte).
    mesClasses: '/lms/eleve/classes',
    // En-tête et programme semaine par semaine ; `du` et `au` facultatifs, ensemble.
    programme: (classe) => `/lms/classes/${classe}/programme`,
  },
}

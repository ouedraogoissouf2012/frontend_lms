/**
 * Les chemins des RÉGLAGES DE L'ÉCOLE de l'appelant (lms_backend#1936, R3 et R4) : ses rappels de séance et son fuseau
 * horaire. Sortis de `endpoints.js` pour la garde de taille (≤300 lignes) ; `endpoints.js` les étale tels quels, et la
 * garde de contrat (scripts/lint-api-contract.mjs) les lit par l'import de la carte.
 */
export const endpointsReglagesDeLEcole = {
  reglagesDeLEcole: {
    // GET sous `pilotage.consulter` (le coordinateur consulte), PUT sous `rappels.reglages` (l'administration).
    rappels: '/lms/rappels/reglages',
    // GET sous `pilotage.consulter`, PUT sous `ecole.fuseau` (l'administration).
    fuseau: '/lms/ecole/fuseau',
  },
}

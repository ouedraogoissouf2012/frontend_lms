/**
 * #861 — la largeur dont la grille du mois a besoin pour montrer ses sept colonnes lisibles. En dessous, le mois
 * n'est pas proposé : l'Emploi du temps montre sa liste, le Calendrier de l'année s'ouvre en « Liste ».
 *
 * Même valeur que `$grille-largeur-min` (src/assets/styles/_grille-calendrier.scss), qui règle le CSS : une requête
 * média ne lit pas une constante JS ; un test compare les deux (tests/unit/emploiDuTempsTelephone861.test.js).
 */
export const GRILLE_LARGEUR_MIN = 640

/** La grille tient : la fenêtre dépasse sa largeur minimale (le CSS la cache jusqu'à 640 px inclus). */
export const REQUETE_GRILLE_TIENT = `(min-width: ${GRILLE_LARGEUR_MIN + 1}px)`

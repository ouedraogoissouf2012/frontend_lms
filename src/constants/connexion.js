/**
 * #864 (recette du 22/12, C01 et C03) — les textes de la page de connexion qui NOMMENT le produit. Ils vivent ici, hors
 * du composant, comme la marque de /ouvrir-une-ecole (constants/ouvrirEcole.js, #847) : la garde OCP
 * (scripts/lint-ocp.mjs) refuse le mot dans src/components et src/views, où il signalerait un couplage au mode
 * d'établissement. Ce n'en est pas un : aucun comportement n'en dépend.
 */

export const TITRE_CONNEXION = 'KLASSCI – Espace de cours en ligne'

export const QUESTION_DEMANDE_ECOLE = 'Votre établissement n’utilise pas encore KLASSCI ?'

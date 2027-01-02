/**
 * #865 E01 — les types d'établissement d'une demande d'ouverture, tels que le serveur les accepte (lms,
 * `App\Enums\TypeEtablissement`, lms_backend#1981) : valeurs du contrat et libellés décidés par le user le 01/01/2027,
 * apostrophe droite comprise. Partagés par le formulaire public (/ouvrir-une-ecole) et l'écran supradmin des demandes.
 */

export const TYPE_AUTRE = 'autre'

export const TYPES_ETABLISSEMENT = Object.freeze([
  Object.freeze({ valeur: 'universite_ou_grande_ecole', libelle: 'Université ou grande école' }),
  Object.freeze({ valeur: 'superieur_prive', libelle: "Établissement d'enseignement supérieur privé (BTS, licence)" }),
  Object.freeze({ valeur: 'lycee_ou_college', libelle: 'Lycée ou collège' }),
  Object.freeze({ valeur: 'centre_de_formation_professionnelle', libelle: 'Centre de formation professionnelle' }),
  Object.freeze({ valeur: TYPE_AUTRE, libelle: 'Autre (préciser)' }),
])

const LIBELLES = new Map(TYPES_ETABLISSEMENT.map((t) => [t.valeur, t.libelle]))

/** Une valeur acceptée par le serveur ? */
export function estUnType(valeur) {
  return LIBELLES.has(valeur)
}

/**
 * Le type d'une demande, pour le supradmin : son libellé ; « Autre » suivi de la précision saisie ; « Non renseigné »
 * pour une demande déposée sans type (avant E01), comme le téléphone. Une valeur inconnue de l'écran (un type ajouté au
 * serveur avant le front) n'est jamais montrée brute.
 */
export function libelleDuType(type, precision) {
  if (!type) return 'Non renseigné'
  if (type === TYPE_AUTRE) {
    const texte = String(precision ?? '').trim()
    return texte ? `Autre : ${texte}` : 'Autre'
  }
  return LIBELLES.get(type) ?? 'Type non reconnu'
}

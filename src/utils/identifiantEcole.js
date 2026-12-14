import { elaguerCommeLeServeur, longueurCommeLeServeur } from '@/utils/texteCommeLeServeur'

/**
 * #781 (D5) — la règle de l'identifiant de l'école, celle du serveur (DecideSchoolRequestRequest.php:36,
 * `max:50|regex:/^[a-z0-9\-]+$/`), jugée sur le texte élagué comme il l'élague. Vide, il est tiré du nom de l'école.
 */
export const REGLE_IDENTIFIANT = 'Lettres minuscules, chiffres et tirets ; 50 caractères au plus.'
const IDENTIFIANT_MAX = 50

/** @returns {string} ce qui ne va pas dans l'identifiant, ou '' s'il tient la règle */
export function defautDeLIdentifiant(slug) {
  const identifiant = elaguerCommeLeServeur(slug)
  if (identifiant === '') return ''
  if (longueurCommeLeServeur(identifiant) > IDENTIFIANT_MAX) return "L'identifiant ne doit pas dépasser 50 caractères."
  if (!/^[a-z0-9-]+$/.test(identifiant)) {
    return "L'identifiant ne prend que des lettres minuscules sans accent, des chiffres et des tirets."
  }

  return ''
}

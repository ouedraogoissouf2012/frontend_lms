/**
 * La présence calculée depuis la visio, dans l'appel (#797, écran de lms_backend#1885 lot 2).
 *
 * Le serveur rend, par élève, `presence_calculee` : `{ mark, pourcentage, minutes, minutes_base, base, provisoire }`,
 * ou `null` sans visio démarrée. Il décide seul l'ORIGINE de la marque enregistrée : `visio` si elle égale son calcul
 * non provisoire, sinon `delegated`. L'écran n'envoie jamais d'origine ; il dit seulement ce qu'il montre.
 *
 * - Pré-remplissage : SEULEMENT un élève sans marque, et un calcul clos. Un calcul provisoire (visio en cours) montre
 *   le temps passé, et laisse « À marquer » : il rapporte le temps écoulé à toute la séance.
 * - Une marque enregistrée garde son origine : on la dit.
 */

const ORIGINES = Object.freeze({
  visio: 'calculé depuis la visio',
  delegated: 'marqué à la main',
  code: 'émargé par code',
  paper: 'reporté du papier',
})

/**
 * La marque à montrer à l'ouverture : la marque enregistrée, sinon le calcul clos, sinon rien.
 * @param {{ mark: ?string, presence_calculee?: ?{ mark: string, provisoire: boolean } }} eleve
 * @returns {?string}
 */
export function marqueInitiale(eleve) {
  if (eleve.mark) return eleve.mark
  const calcul = eleve.presence_calculee
  return calcul && calcul.provisoire === false ? calcul.mark : null
}

/**
 * Vrai si la marque montrée vient du calcul, et non d'un enregistrement.
 * @param {{ mark: ?string, presence_calculee?: ?object }} eleve
 */
export function estPrerempli(eleve) {
  return !eleve.mark && marqueInitiale(eleve) !== null
}

/**
 * « 42 min sur 60, 70 % », ou, visio en cours, « 12 min jusqu'ici, sur 60 prévues ». Rien sans calcul.
 * @param {?{ pourcentage: number, minutes: number, minutes_base: number, provisoire: boolean }} calcul
 * @returns {string}
 */
export function tempsEnVisio(calcul) {
  if (!calcul) return ''
  if (calcul.provisoire) return `${calcul.minutes} min jusqu’ici, sur ${calcul.minutes_base} prévues`
  return `${calcul.minutes} min sur ${calcul.minutes_base}, ${calcul.pourcentage} %`
}

/**
 * D'où vient la marque montrée : l'origine enregistrée, ou, pour une marque pas encore enregistrée, le calcul (tant
 * qu'on ne l'a pas changée) ou la main (dès qu'on la change). Rien tant que rien n'est posé.
 * @param {{ mark: ?string, origin: ?string, presence_calculee?: ?object }} eleve
 * @param {?string} marqueCourante la marque choisie à l'écran
 * @returns {string}
 */
export function origineDeLaMarque(eleve, marqueCourante) {
  if (!marqueCourante) return ''
  if (eleve.mark && marqueCourante === eleve.mark) return ORIGINES[eleve.origin] ?? ''
  const calcul = eleve.presence_calculee
  if (calcul && calcul.provisoire === false) {
    return marqueCourante === calcul.mark ? ORIGINES.visio : 'corrigé à la main'
  }
  return ORIGINES.delegated
}

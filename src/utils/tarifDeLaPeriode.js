/**
 * #784 — le tarif d'une période. Le serveur garde un entier en plus petite unité monétaire et une devise de trois
 * lettres, sans liste ni défaut (StoreTrainingSessionRequest:61-62, `devise` nullable). Seules XOF et XAF sont
 * proposées : deux devises sans centimes, où « le montant = l'unité » reste vrai. Une autre devise forcerait une saisie
 * en centimes (hors périmètre, ARRÊT 1 D4).
 */

export const DEVISES = Object.freeze([
  Object.freeze({ code: 'XOF', libelle: 'FCFA, zone UEMOA (XOF)' }),
  Object.freeze({ code: 'XAF', libelle: 'FCFA, zone CEMAC (XAF)' }),
])

export const DEVISE_PAR_DEFAUT = 'XOF'

/** Rien ne dit qu'un tarif vide veut dire « gratuit » : le serveur garde null, sans ce sens. */
export const AIDE_TARIF = 'Montant demandé à l\'élève pour cette période, en FCFA. Laissez vide si aucun montant n\'est demandé.'

export const DEFAUT_TARIF = 'Le tarif s\'écrit en nombre entier de FCFA, sans virgule ni signe.'

const SANS_CENTIMES = new Set(DEVISES.map((d) => d.code))
const grouper = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)

/**
 * La saisie du tarif juge comme le serveur (`integer|min:0`) : un entier positif ou nul, ou rien.
 * @param {string|number} saisie
 * @returns {string} le défaut, ou ''
 */
export function defautDuTarif(saisie) {
  const texte = String(saisie ?? '').trim()
  if (texte === '') return ''

  return /^\d+$/.test(texte) ? '' : DEFAUT_TARIF
}

/**
 * Ce que la carte dit du tarif : rien sans tarif (jamais « 0 », jamais « gratuit ») ; sinon le montant groupé.
 * @param {{ tarif?: number|null, devise?: string|null }} periode
 * @returns {string}
 */
export function tarifDeLaPeriode(periode) {
  const tarif = periode?.tarif
  if (!Number.isInteger(tarif)) return ''
  const devise = periode?.devise
  if (!devise) return `Tarif : ${grouper(tarif)} (devise non renseignée)`
  if (SANS_CENTIMES.has(devise)) return `Tarif : ${grouper(tarif)} FCFA (${devise})`

  return `Tarif : ${grouper(tarif)} (${devise}, en plus petite unité)`
}

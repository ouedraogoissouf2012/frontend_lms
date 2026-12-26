/**
 * #864 (recette du 22/12, C04) — « Ouvrir une école » restait sur la connexion au premier clic, puis s'ouvrait au
 * second. Non reproduit ; une des deux causes plausibles est fermée ici : après un déploiement, les morceaux de
 * l'application changent de nom, et une page restée ouverte demande l'ancien. vue-router échoue alors (« Failed to fetch
 * dynamically imported module ») et le clic semble ne rien faire. La page visée est rechargée UNE fois : le serveur rend
 * la nouvelle version. Une seconde erreur sur la même page, dans le même onglet, ne recharge plus, pour ne jamais
 * boucler (l'erreur reste alors celle du routeur).
 */

/** Les messages des trois moteurs pour un module dynamique introuvable. */
export const MODULE_PERIME = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i

const CLE = 'lms:rechargement-module-perime'

/**
 * @param {unknown} erreur l'erreur de navigation remise par `router.onError`
 * @param {{ fullPath?: string }} to la destination
 * @param {{ stockage?: Pick<Storage, 'getItem' | 'setItem'>, location?: Pick<Location, 'assign'> }} [env]
 * @returns {boolean} vrai si la page visée est rechargée
 */
export function rechargerSurModulePerime(erreur, to, { stockage = globalThis.sessionStorage, location = globalThis.location } = {}) {
  if (!MODULE_PERIME.test(String(erreur?.message ?? ''))) return false
  const cible = to?.fullPath ?? '/'
  try {
    if (stockage.getItem(CLE) === cible) return false
    stockage.setItem(CLE, cible)
  } catch {
    // Stockage refusé (navigation privée stricte) : sans mémoire, aucun rechargement, jamais de boucle.
    return false
  }
  location.assign(cible)
  return true
}

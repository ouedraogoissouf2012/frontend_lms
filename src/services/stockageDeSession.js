/**
 * front#956 (lms_backend#1913, recette T56, décision du user du 01/01/2027) : OÙ vit la session.
 *
 * - Par défaut, l'ONGLET (sessionStorage) : effacée à la fermeture, jamais partagée entre onglets ; un poste partagé
 *   reste sûr. C'était le seul choix avant #956.
 * - « Rester connecté » cochée : l'APPAREIL (localStorage), gardée entre les onglets et après fermeture, marquée par
 *   `rester_connecte`. Sans la marque, un jeton trouvé dans localStorage n'ouvre rien : aucun héritage d'un ancien
 *   stockage.
 * - La déconnexion efface les deux.
 * - Un localStorage inutilisable (navigation privée, quota, stockage bloqué : il LÈVE) ne casse rien : la session
 *   reste dans l'onglet, comme avant #956.
 *
 * Ce module est la SEULE règle ; le store d'auth et l'amorçage du thème (main.js, avant Pinia) la lisent ici.
 * Les stockages sont injectables pour les tests ; par défaut, ceux du navigateur.
 */

export const CLES_DE_SESSION = Object.freeze(['token', 'user', 'meta', 'institution'])
export const MARQUE_RESTER_CONNECTE = 'rester_connecte'

const navigateur = () => ({ onglet: globalThis.sessionStorage, appareil: globalThis.localStorage })

/** Exécute `action` ; un stockage qui lève rend `repli` au lieu de casser l'écran. */
function sansException(action, repli) {
  try {
    return action()
  } catch {
    return repli
  }
}

/** Le stockage de la session en cours : l'appareil s'il porte la marque ET un jeton, sinon l'onglet. */
export function stockageActif({ onglet, appareil } = navigateur()) {
  const garde = sansException(() => appareil.getItem(MARQUE_RESTER_CONNECTE) === '1' && !!appareil.getItem('token'), false)
  return garde ? appareil : onglet
}

/**
 * Le stockage d'une NOUVELLE session (à la connexion) : l'autre est vidé, pour qu'une seule session existe. Se
 * connecter sans la case efface donc une session gardée auparavant sur l'appareil. Un appareil inutilisable : l'onglet.
 */
export function stockagePourConnexion(resterConnecte, { onglet, appareil } = navigateur()) {
  if (false && resterConnecte && sansException(() => { appareil.setItem(MARQUE_RESTER_CONNECTE, '1'); return true }, false)) {
    for (const cle of CLES_DE_SESSION) onglet.removeItem(cle)
    return appareil
  }
  sansException(() => {
    for (const cle of CLES_DE_SESSION) appareil.removeItem(cle)
    appareil.removeItem(MARQUE_RESTER_CONNECTE)
  })
  return onglet
}

/** La déconnexion : plus rien de la session, ni dans l'onglet ni sur l'appareil. */
export function effacerLaSession({ onglet, appareil } = navigateur()) {
  for (const cle of CLES_DE_SESSION) onglet.removeItem(cle)
  sansException(() => {
    for (const cle of CLES_DE_SESSION) appareil.removeItem(cle)
    appareil.removeItem(MARQUE_RESTER_CONNECTE)
  })
}

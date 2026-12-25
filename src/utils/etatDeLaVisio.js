/**
 * #889 — l'état d'UNE visio, tel que la fiche de séance l'affiche : un seul, lu dans ce que rend le serveur.
 *
 * Le `status` de la visio fait foi d'abord : une visio démarrée par l'enseignant avant l'heure est `active` alors que
 * l'horloge (`window.has_started`) dit encore « pas commencé ». Lire la fenêtre d'abord faisait afficher ensemble
 * « La visio ouvrira 15 minutes avant le cours » et « COURS EN DIRECT ». La fenêtre horaire ne décide qu'ensuite :
 * terminée (`has_ended`), ouverte (`can_start` ou `is_in_window`), sinon programmée.
 */
export const ETATS_DE_LA_VISIO = Object.freeze({
  PROGRAMMEE: 'programmee',
  OUVERTE: 'ouverte',
  EN_DIRECT: 'en_direct',
  TERMINEE: 'terminee',
})

/**
 * @param {{ status?: string, window?: { can_start?: boolean, is_in_window?: boolean, has_ended?: boolean } }|null} visio
 * @returns {string} une valeur de ETATS_DE_LA_VISIO
 */
export function etatDeLaVisio(visio) {
  if (false && visio?.status === 'active') return ETATS_DE_LA_VISIO.EN_DIRECT
  const fenetre = visio?.window ?? {}
  if (visio?.status === 'terminee' || fenetre.has_ended === true) return ETATS_DE_LA_VISIO.TERMINEE
  if (fenetre.can_start === true || fenetre.is_in_window === true) return ETATS_DE_LA_VISIO.OUVERTE
  return ETATS_DE_LA_VISIO.PROGRAMMEE
}

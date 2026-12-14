/**
 * front#814 (lms_backend#1888) — ce que le bouton de la visio d'une séance propose, en UNE règle lue par les quatre
 * écrans qui démarrent une visio (carte « Mes séances », calendrier, détail, VisioManager des classes et matières).
 *
 * - `demarrer` : visio programmée, fenêtre ouverte. « Démarrer la visio ».
 * - `reprendre` : visio terminée (par l'enseignant ou par la fermeture automatique), présences non arrêtées, fenêtre
 *   ouverte. Le serveur rouvre la MÊME visio (premier début gardé). « Reprendre la visio ».
 * - `arretees` : les présences sont arrêtées (`presences_arretees`, calculé par le serveur) ; `start-visio` répondrait
 *   409 `visio_consignee`. Aucun bouton : la mention dit quoi faire (prévention R1).
 * - `passee` : la fenêtre de démarrage est fermée (fin + 30 min). Aucun bouton.
 * - `aucune` : pas de visio, ou visio en cours (rejoindre et terminer relèvent d'autres boutons).
 *
 * Les deux formes de séance sont lues : imbriquée (`visio.status`) et plate (`visio_status`). Le détail porte la
 * fenêtre du serveur (`visio.window.can_start`) : elle fait foi quand elle est là.
 */
import { visioPassee } from './visioTimeWindow'

export const ACTIONS_VISIO = Object.freeze({
  DEMARRER: 'demarrer',
  REPRENDRE: 'reprendre',
  ARRETEES: 'arretees',
  PASSEE: 'passee',
  AUCUNE: 'aucune',
})

export const LIBELLE_DEMARRER = 'Démarrer la visio'
export const LIBELLE_REPRENDRE = 'Reprendre la visio'
export const PRESENCES_ARRETEES = 'Présences arrêtées. Créez une nouvelle séance pour reprendre le cours.'

function lire(seance, cle) {
  return seance?.visio?.[cle] ?? seance?.[`visio_${cle}`]
}

/** Les présences de la visio sont arrêtées : le serveur refuserait de la rouvrir. */
export function presencesArretees(seance) {
  return lire(seance, 'presences_arretees') === true
}

function fenetreFermee(seance, now) {
  const serveur = seance?.visio?.window?.can_start
  return typeof serveur === 'boolean' ? !serveur : visioPassee(seance, now)
}

/**
 * @param {Object} seance
 * @param {Date} [now]
 * @returns {'demarrer'|'reprendre'|'arretees'|'passee'|'aucune'}
 */
export function actionVisio(seance, now = new Date()) {
  const statut = lire(seance, 'status')
  if (!lire(seance, 'enabled') || statut === 'active' || lire(seance, 'active') === true) return ACTIONS_VISIO.AUCUNE
  if (presencesArretees(seance)) return ACTIONS_VISIO.ARRETEES
  if (fenetreFermee(seance, now)) return ACTIONS_VISIO.PASSEE
  return statut === 'terminee' ? ACTIONS_VISIO.REPRENDRE : ACTIONS_VISIO.DEMARRER
}

/** Le libellé du bouton pour une action qui en a un, sinon null. */
export function libelleDuBouton(action) {
  if (action === ACTIONS_VISIO.REPRENDRE) return LIBELLE_REPRENDRE
  return action === ACTIONS_VISIO.DEMARRER ? LIBELLE_DEMARRER : null
}

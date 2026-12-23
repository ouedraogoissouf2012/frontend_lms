import { ref } from 'vue'
import { messageForReason } from '@/services/errorHandler'
import { displayMessage } from '@/services/displayMessage'
import { notifyVisioInfo, notifyVisioWarning } from '@/services/visioFeedback'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

/** Le motif du 404 du heartbeat quand la visio est EN COURS mais la participation fermée (lms_backend#1903). */
export const MOTIF_RETOUR = 'participation_closed'

/** L'information d'un retour réussi : la coupure n'est pas cachée, et son temps n'est pas compté. */
export const RETOUR_REUSSI = 'Votre connexion a été interrompue : votre présence est de nouveau suivie.'

/**
 * Ce que fait la salle quand le heartbeat répond 404 (#816). Avant, elle se fermait en silence, quel qu'en soit le
 * motif : un élève coupé pour inactivité (lms_backend#1886) sortait d'un cours toujours en cours, sans un mot.
 *
 * - `participation_closed` : UN SEUL retour (`join`, qui ouvre une nouvelle session de présence, #1885). La salle n'est
 *   pas touchée, le heartbeat repart, une information le dit. Un retour qui ne tient pas (un nouveau 404 avant tout
 *   signal accepté) ne se répète pas : la salle se ferme, avec un motif. Jamais de boucle de retours.
 * - un motif connu du catalogue (`visio_ended`…) : la salle se ferme AVEC ce motif.
 * - sans motif (séance introuvable, ou serveur d'avant lms_backend#1903) : la salle reste, la présence est dite « non
 *   suivie », et le retour se demande à la main. Par défaut, l'élève est averti, jamais éjecté.
 *
 * @param {Object} opts
 * @param {() => (number|string|null)} opts.getSeanceId - la séance de la salle ouverte
 * @param {(seanceId: number|string) => Promise<{ success?: boolean, reason?: string }>} opts.rejoindre - `join`
 * @param {() => void} opts.reprendre - relance le heartbeat
 * @param {() => void} opts.fermer - ferme la salle (l'état local seulement : le serveur l'a déjà fermée)
 */
export function useRetourDePresence({ getSeanceId, rejoindre, reprendre, fermer }) {
  const nonSuivie = ref(false)
  /** Vrai entre un retour et le premier signal accepté qui le suit : un 404 dans cet intervalle = le retour n'a pas tenu. */
  let retourSansSignal = false
  /** Garde SYNCHRONE : deux 404 simultanés ne lancent qu'un seul retour. */
  let enCours = false

  const oublier = () => {
    nonSuivie.value = false
    retourSansSignal = false
  }

  const fermerAvec = (message) => {
    oublier()
    fermer()
    notifyVisioWarning(message)
  }

  const revenir = async () => {
    const seanceId = getSeanceId()
    if (enCours || !seanceId) return
    enCours = true
    try {
      const reponse = await rejoindre(seanceId)
      if (!reponse?.success) {
        fermerAvec(messageForReason(reponse?.reason) ?? ERROR_MESSAGES.presenceNonRetablie)
        return
      }
      nonSuivie.value = false
      retourSansSignal = true
      reprendre()
      notifyVisioInfo(RETOUR_REUSSI)
    } catch (error) {
      fermerAvec(displayMessage(error, ERROR_MESSAGES.presenceNonRetablie))
    } finally {
      enCours = false
    }
  }

  const surPerte = async (reason) => {
    if (reason === MOTIF_RETOUR) {
      if (retourSansSignal && reason === null) fermerAvec(ERROR_MESSAGES.presenceNonRetablie) // D74 : falsification
      else await revenir()
      return
    }
    const motif = messageForReason(reason)
    if (motif) fermerAvec(motif)
    else nonSuivie.value = true
  }

  const surSignal = () => {
    retourSansSignal = false
    nonSuivie.value = false
  }

  return { nonSuivie, surPerte, surSignal, revenir, oublier }
}

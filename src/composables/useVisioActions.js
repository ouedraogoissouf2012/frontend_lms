import { ref } from 'vue'
import { userError } from '@/utils/userError'
import { messageForReason } from '@/services/errorHandler'
import { displayMessage } from '@/services/displayMessage'
import lmsService from '@/services/lms'
import attendanceExportService from '@/services/attendanceExport'
import { useDemarrerEtEntrer } from '@/composables/useDemarrerEtEntrer'
import { useTrackedVisioJoin } from '@/composables/useTrackedVisioJoin'
import { requireVisioRoomId } from '@/constants/visio'
import {
  confirmVisioAction,
  confirmerLaProgrammation,
  notifyVisioError,
  notifyVisioSuccess,
} from '@/services/visioFeedback'

/**
 * Composable d'actions visio (extrait de VisioManager.vue, G8).
 *
 * Encapsule l'état `loading` et l'orchestration des appels (programmer /
 * désactiver / démarrer / terminer / télécharger PDF / rejoindre). Les appels
 * services et événements restent stables ; les
 * retours utilisateur passent par les toasts et confirmations modales du projet.
 *
 * @param {{ seance: Object }} props - props réactives du composant (lit props.seance).
 * @param {(event: string, ...args: any[]) => void} emit - fonction emit du setup.
 */
export function useVisioActions(props, emit) {
  const loading = ref(false)
  // #814 : le refus du dernier démarrage (409 `visio_consignee`, `seance_past`…), lu sous le bouton (R2).
  const erreurDeDemarrage = ref(null)
  // #883 : l'entrée en vol, et son refus, lus sous « Rejoindre la visio ».
  const entreeEnCours = ref(false)
  const erreurDeConnexion = ref(null)
  const { demarrerEtEntrer } = useDemarrerEtEntrer({ repli: 'Impossible de démarrer la visio' })

  /**
   * Coordinateur: Programmer la visio
   */
  async function programmerVisio() {
    // #871-b (VIS02/VIS04) : la confirmation montre la séance (titre, classe, créneau, responsable, démarrage).
    if (!await confirmerLaProgrammation(props.seance)) {
      return
    }

    loading.value = true
    try {
      const response = await lmsService.toggleVisio(props.seance.id, true, 'jitsi')

      if (response && response.success) {
        emit('visio-updated', response.data)
        notifyVisioSuccess('Visioconférence programmée avec succès.')
      } else {
        throw userError(messageForReason(response?.reason) ?? 'Erreur lors de la programmation')
      }
    } catch (error) {
      console.error('[VisioManager] Erreur programmation visio:', error)
      notifyVisioError(error, 'Erreur lors de la programmation')
    } finally {
      loading.value = false
    }
  }

  /**
   * Coordinateur: Désactiver la visio
   */
  async function desactiverVisio() {
    if (!await confirmVisioAction('Voulez-vous désactiver la visioconférence pour cette séance ?', {
      variant: 'danger',
    })) {
      return
    }

    loading.value = true
    try {
      const response = await lmsService.toggleVisio(props.seance.id, false)

      if (response && response.success) {
        emit('visio-updated', response.data)
        notifyVisioSuccess('Visioconférence désactivée avec succès.')
      } else {
        throw userError(messageForReason(response?.reason) ?? 'Erreur lors de la désactivation')
      }
    } catch (error) {
      console.error('[VisioManager] Erreur désactivation visio:', error)
      notifyVisioError(error, 'Erreur lors de la désactivation')
    } finally {
      loading.value = false
    }
  }

  /**
   * Enseignant : démarrer la visio puis y entrer, par la suite commune (#857, #883). Le refus se lit sous le bouton
   * (DemarrerLaVisio, `erreurDeDemarrage`).
   */
  async function demarrerVisio() {
    loading.value = true
    erreurDeDemarrage.value = null
    try {
      const resultat = await demarrerEtEntrer(props.seance.id)
      emit('visio-updated', resultat?.data)
    } catch (error) {
      console.error('[VisioManager] Erreur démarrage visio:', error)
      erreurDeDemarrage.value = displayMessage(error, 'Erreur lors du démarrage de la visio')
    } finally {
      loading.value = false
    }
  }

  /**
   * Enseignant: Terminer la séance pour tous les participants
   * Ferme immédiatement tous les participants avec leurs heures réelles
   */
  async function terminerPourTous() {
    const confirmer = await confirmVisioAction(
      '🔚 Voulez-vous vraiment terminer cette séance pour TOUS les participants ?\n\n' +
      '✅ Chaque participant sera déconnecté avec son heure réelle de départ.\n' +
      '❌ Cette action est irréversible.',
      {
        confirmLabel: 'Terminer pour tous',
        variant: 'danger',
      }
    )

    if (!confirmer) return

    loading.value = true
    try {
      console.log('🔚 Fermeture de la séance pour tous...')

      // Appeler endVisio() qui ferme tous les participants
      const response = await lmsService.endVisio(props.seance.id)

      if (response.success) {
        console.log('✅ Séance fermée avec succès')
        // #582 : la clé que rend end-visio (participants_count) ; sans nombre, la phrase n'en a pas.
        const n = response.data?.participants_count
        notifyVisioSuccess(Number.isFinite(n) ? `Séance terminée : ${n} participant(s) déconnecté(s).` : 'Séance terminée.')

        // Rafraîchir les données
        emit('visio-updated', { ...props.seance, visio_active: false })
      } else {
        throw userError(messageForReason(response?.reason) ?? 'Erreur lors de la fermeture')
      }
    } catch (error) {
      console.error('[VisioManager] Erreur fermeture séance:', error)
      notifyVisioError(error, 'Erreur lors de la fermeture')
    } finally {
      loading.value = false
    }
  }

  async function telechargerPresences() {
    loading.value = true
    try {
      await attendanceExportService.exportPdf(props.seance.id)
    } catch (error) {
      notifyVisioError(error, 'Erreur lors du téléchargement du PDF')
    } finally {
      loading.value = false
    }
  }

  /**
   * Étudiant : rejoindre la visio (salle embarquée, présence suivie). #883 : l'attente (« Ouverture de la visio… ») et
   * le refus se lisent sous « Rejoindre la visio », plus dans un toast.
   */
  async function rejoindreVisio() {
    if (entreeEnCours.value) return
    erreurDeConnexion.value = null
    if (!props.seance.visio_active) {
      erreurDeConnexion.value = "La visio n'est pas encore démarrée par l'enseignant."
      return
    }

    entreeEnCours.value = true
    try {
      // Garde AVANT tout appel réseau : sans salle, on échoue ici et non après `join`, qui écrit déjà la présence
      // en base (#469). La salle vient ensuite de la réponse de `join`, qui porte le jeton d'accès.
      requireVisioRoomId(props.seance)
      // Les stores ne sont lus qu'ici, au geste : le composable se crée sans exiger Pinia.
      await useTrackedVisioJoin('Etudiant').joinTrackedVisio(props.seance)
    } catch (error) {
      console.error('[VisioManager] Erreur rejoindre visio:', error)
      erreurDeConnexion.value = displayMessage(error, 'Erreur lors de la connexion à la visio')
    } finally {
      entreeEnCours.value = false
    }
  }

  return {
    loading,
    erreurDeDemarrage,
    entreeEnCours,
    erreurDeConnexion,
    programmerVisio,
    desactiverVisio,
    demarrerVisio,
    terminerPourTous,
    telechargerPresences,
    rejoindreVisio
  }
}

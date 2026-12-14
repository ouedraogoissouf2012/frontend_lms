import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import lmsService from '@/services/lms'
import { lmsSeancesService } from '@/services/lmsSeances'
import { useAuthStore } from '@/stores/auth'
import { useVisioStore } from '@/stores/visio'
import { messageForReason } from '@/services/errorHandler'
import { displayMessage } from '@/services/displayMessage'
import { userError } from '@/utils/userError'
import { explicationDuDepart, peutTerminerLaSeance } from '@/utils/departDeLaVisio'

const FIN_ECHOUEE = 'La séance n’a pas pu être terminée.'

/** Les deux chemins de sortie : le bouton du LMS (avant la sortie), le raccrochage dans Jitsi (après). */
export const CHEMINS = Object.freeze({ BOUTON: 'bouton', JITSI: 'jitsi' })

/**
 * #796 (remarque n° 12) — la fenêtre de départ, UNE pour les deux chemins de sortie (ARRÊT 1 validé).
 *
 * - « Quitter le cours » (bouton du LMS) : pour qui peut terminer, la fenêtre s'ouvre AVANT la sortie ; les autres
 *   (élève, admin) sortent sans choix, comme avant.
 * - Raccrocher dans Jitsi (`visio:teacher-left`, émis par le store pour qui peut terminer) : la même fenêtre, après la
 *   sortie ; elle remplace la confirmation brute de #582. « Rester » n'y a pas de sens : il n'est pas offert.
 * - « Terminer la séance pour tous » : `end-visio`, puis la sortie (chemin du bouton). Un refus se lit dans la fenêtre
 *   (R2) ; rien ne sort. Un envoi à la fois.
 * - Après la fin, l'étape suivante : « Faire l'appel » si le serveur SERT l'appel à ce lecteur (`GET /appel` en 200) ;
 *   un refus (403, école KLASSCI) le tait. Rien n'est deviné.
 */
export function useChoixDeDepart() {
  const auth = useAuthStore()
  const visioStore = useVisioStore()

  const ouvert = ref(false)
  const chemin = ref(null)
  const seanceId = ref(null)
  const envoi = ref(false)
  const erreur = ref(null)
  const terminee = ref(false)
  const appelServi = ref(false)

  const explication = computed(() => explicationDuDepart(auth.currentUser))
  const peutRester = computed(() => chemin.value === CHEMINS.BOUTON)

  function ouvrir(par, id) {
    chemin.value = par
    seanceId.value = id
    erreur.value = null
    terminee.value = false
    appelServi.value = false
    ouvert.value = true
  }

  function fermer() {
    ouvert.value = false
  }

  /** Le bouton « Quitter le cours » de la salle. */
  async function quitterLeCours() {
    if (!peutTerminerLaSeance(auth.currentUser) || !visioStore.activeSeanceId) return visioStore.leaveVisio()
    ouvrir(CHEMINS.BOUTON, visioStore.activeSeanceId)
  }

  async function appelEstServi(id) {
    try {
      await lmsSeancesService.getAppel(id)
      return true
    } catch {
      return false
    }
  }

  async function terminerPourTous() {
    if (envoi.value || !seanceId.value) return
    envoi.value = true
    erreur.value = null
    try {
      const reponse = await lmsService.endVisio(seanceId.value)
      if (reponse?.success !== true) throw userError(messageForReason(reponse?.reason) ?? FIN_ECHOUEE)
      if (chemin.value === CHEMINS.BOUTON) await visioStore.leaveVisio()
      appelServi.value = await appelEstServi(seanceId.value)
      terminee.value = true
    } catch (err) {
      erreur.value = displayMessage(err, FIN_ECHOUEE)
    } finally {
      envoi.value = false
    }
  }

  /** « Quitter seulement » : la sortie (chemin du bouton) ; après un raccrochage, elle est déjà faite. */
  async function quitterSeulement() {
    const par = chemin.value
    fermer()
    if (par === CHEMINS.BOUTON) await visioStore.leaveVisio()
  }

  function surRaccrochage(evenement) {
    const id = evenement?.detail?.seanceId
    if (id) ouvrir(CHEMINS.JITSI, id)
  }

  onMounted(() => window.addEventListener('visio:teacher-left', surRaccrochage))
  onBeforeUnmount(() => window.removeEventListener('visio:teacher-left', surRaccrochage))

  return {
    ouvert, chemin, seanceId, envoi, erreur, terminee, appelServi, explication, peutRester,
    quitterLeCours, terminerPourTous, quitterSeulement, rester: fermer, fermer,
  }
}

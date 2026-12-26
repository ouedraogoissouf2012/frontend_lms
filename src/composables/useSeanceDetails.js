import { ref, computed, onMounted, watch } from 'vue'
import { formatDateWeekday, formatTime as fmtTime } from '@/utils/formatters'
import { useRoute, useRouter } from 'vue-router'
import lmsService from '@/services/lms'
import { auth } from '@/services/api'
import { toast } from '@/composables/useToast'
import { messageDe } from '@/services/errorHandler'
import { estPannePassagere } from '@/utils/pannePassagere'
import { displayMessage } from '@/services/displayMessage'
import { hasRole, isStudent as roleIsStudent, isTeacher as roleIsTeacher, ROLES } from '@/constants/roles'
import { isVisioRecordingProviderEnabled } from '@/constants/visio'
import { useTrackedVisioJoin } from '@/composables/useTrackedVisioJoin'
import { useDemarrerEtEntrer } from '@/composables/useDemarrerEtEntrer'
import { useVisioRecordingControls } from '@/composables/useVisioRecordingControls'
import { useVisioStore } from '@/stores/visio'
import {
  confirmVisioAction,
  notifyVisioSuccess,
  notifyVisioWarning,
} from '@/services/visioFeedback'

/**
 * Couche données/logique de la vue SeanceDetails (#H6 ≤300).
 *
 * Couche de chargement des détails (LMS), démarrage/jonction visio (lien Jitsi),
 * masquage côté étudiant et formatage date/heure.
 */
export function useSeanceDetails() {
  const route = useRoute()
  const router = useRouter()

  const loading = ref(false)
  const error = ref(null)
  // Un nouvel essai seulement sur une panne passagère (5xx, 429, réseau) : un refus définitif ne se
  // lève pas en réessayant (lot « retour honnête », 10/11).
  const canRetry = ref(true)
  const seance = ref(null)
  const visio = ref(null)
  const participants = ref({
    teacher: null,
    students: [],
    total: 0
  })
  const roomActive = ref(false) // Géré par le LMS (statut room)
  const joiningVisio = ref(false)
  // #814 : le démarrage en vol (un 2ᵉ clic n'en relance pas un), et son refus, lu sous le bouton (R2).
  const demarrageEnCours = ref(false)
  const erreurDeDemarrage = ref(null)
  // #857 : le refus d'une entrée (« Rejoindre le cours »), lu à côté du bouton, plus dans un toast.
  const erreurDeConnexion = ref(null)
  const { joinTrackedVisio } = useTrackedVisioJoin('Utilisateur')
  const { demarrerEtEntrer } = useDemarrerEtEntrer({ repli: 'Impossible de démarrer la visioconférence', nomParDefaut: 'Utilisateur' })

  const seanceId = computed(() => parseInt(route.params.id))

  const user = computed(() => auth.getUser())

  const isTeacher = computed(() => hasRole(user.value, [ROLES.ENSEIGNANT, ROLES.COORDINATEUR]))
  const isStudent = computed(() => roleIsStudent(user.value))

  const canManageRecording = computed(() => roleIsTeacher(user.value))
  const recordingProviderEnabled = computed(() => isVisioRecordingProviderEnabled(visio.value))

  const {
    recordingActionLoading,
    recordingPolling,
    startRecording,
    stopRecording,
  } = useVisioRecordingControls({
    seanceId,
    visio,
    canManageRecording,
    recordingProviderEnabled,
  })

  /** Ce que la réponse dit de la séance, posé sur la fiche. */
  function appliquer(donnees) {
    seance.value = donnees.seance
    visio.value = donnees.visio
    // Les participants ne sont retournés QUE pour les enseignants/coordinateurs ; pour les étudiants, les valeurs
    // par défaut.
    participants.value = donnees.participants || { teacher: null, students: [], total: 0 }
    // Vérifier si la room est accessible (nouveau champ is_accessible)
    roomActive.value = visio.value?.window?.is_accessible || false
  }

  /**
   * #906 — relit la séance sans rien casser de ce qui est affiché : ni chargeur plein écran, ni page d'erreur. Un échec
   * est tracé, la fiche reste telle quelle (le motif d'un refus reste sous son bouton).
   */
  async function relireLaSeance() {
    try {
      const data = await lmsService.getSeanceDetails(seanceId.value)
      if (data?.success) appliquer(data.data)
    } catch (err) {
      console.error('Relecture de la séance impossible :', err)
    }
  }

  /** @param {{ silencieux?: boolean }} [options] silencieux : une relecture, sans le chargeur plein écran (#882). */
  async function loadSeanceDetails({ silencieux = false } = {}) {
    if (!silencieux) loading.value = true
    error.value = null
    canRetry.value = true

    try {
      console.log('fa-calendar Chargement détails séance:', seanceId.value)

      const data = await lmsService.getSeanceDetails(seanceId.value)

      console.log('fa-check-circle Données séance reçues:', data)

      if (data.success) {
        appliquer(data.data)

        console.log('📹 Visio:', visio.value?.enabled ? 'Activée' : 'Désactivée')
        console.log('📹 Status:', visio.value?.status || 'null')
        console.log('fa-clock-o Fenêtre accessible:', roomActive.value)
        console.log('fa-users Participants inclus:', data.data.participants ? 'Oui (enseignant)' : 'Non (étudiant)')
      } else {
        error.value = 'Séance non trouvée'
        // Une réponse sans succès n'est pas une panne passagère : réessayer n'y changera rien.
        canRetry.value = false
      }
    } catch (err) {
      console.error('fa-times-circle Erreur chargement séance:', err)
      // Le motif du refus (ex. 401 `klassci_token_missing`, lot 3d), jamais un texte générique qui le cache.
      error.value = displayMessage(err, 'Erreur lors du chargement de la séance')
      canRetry.value = estPannePassagere(err)
    } finally {
      loading.value = false
    }
  }

  async function startVisio() {
    if (demarrageEnCours.value) return
    if (!user.value) {
      notifyVisioWarning('Vous devez être connecté.')
      return
    }

    demarrageEnCours.value = true
    erreurDeDemarrage.value = null
    try {
      // #883 : la suite commune « démarrer puis entrer » (#857) ; un refus lève son motif, lu sous le bouton.
      await demarrerEtEntrer(seanceId.value)

      // Marquer comme active localement
      roomActive.value = true

      // Recharger les détails pour voir le nouveau status
      await loadSeanceDetails()

      notifyVisioSuccess('Visioconférence démarrée. Les étudiants peuvent maintenant rejoindre.')
    } catch (err) {
      console.error('Erreur démarrage visio:', err)
      const motif = displayMessage(err, 'Erreur lors du démarrage de la visioconférence')
      // #906 : un démarrage RÉUSSI suivi d'une entrée coupée laisse la séance en direct ; la fiche doit le dire, et
      // proposer d'entrer, plus de démarrer. La suite commune ne dit pas quelle étape a échoué : la fiche relit. Le
      // motif suit le bouton affiché : en direct, il se lit sous « Rejoindre le cours » (#857), sinon sous « Démarrer ».
      await relireLaSeance()
      if (visio.value?.status === 'active') erreurDeConnexion.value = motif
      else erreurDeDemarrage.value = motif
    } finally {
      demarrageEnCours.value = false
    }
  }

  /** #857 : la raison pour laquelle on n'entre pas encore, ou null. */
  function obstacleALEntree() {
    if (!user.value) return 'Vous devez être connecté.'
    if (!visio.value || !visio.value.enabled) return 'La visioconférence n\'est pas activée pour cette séance.'
    if (visio.value.status !== 'active') {
      return 'La visioconférence n\'est pas encore active. Veuillez attendre que l\'enseignant démarre le cours.'
    }
    return null
  }

  async function joinVisio() {
    // D17 : `join` écrit la présence ; un 2ᵉ clic pendant le vol en écrirait une seconde.
    if (joiningVisio.value) return
    // #857 : tout refus se lit à côté de « Rejoindre le cours » (role="alert"), jamais hors de vue.
    erreurDeConnexion.value = obstacleALEntree()
    if (erreurDeConnexion.value) return

    joiningVisio.value = true

    try {
      console.log('👨‍fa-graduation-cap Étudiant rejoint la visio...')

      await joinTrackedVisio(seance.value || { id: seanceId.value }, {
        roomSource: visio.value,
        displayName: user.value.name,
      })

      console.log('fa-check-circle Utilisateur a rejoint la visio avec tracking global')
    } catch (err) {
      console.error('fa-times-circle Erreur rejoindre visio:', err)

      // #429 : le motif du refus passe par le catalogue unique (userMessage posé par
      // l'intercepteur), jamais par le texte du serveur ni par un catalogue local.
      erreurDeConnexion.value = displayMessage(err, 'Erreur lors de la connexion à la visioconférence')
    } finally {
      joiningVisio.value = false
    }
  }

  // #283 : délègue au formatter canonique (repli local conservé).
  function formatDate(date) {
    return formatDateWeekday(date, { fallback: 'Non défini' })
  }

  async function hideSeance() {
    if (!await confirmVisioAction('Voulez-vous vraiment masquer cette séance de votre liste ?', {
      title: 'Masquer la séance',
      confirmLabel: 'Masquer',
    })) {
      return
    }

    try {
      const id = seance.value.id || seance.value.klassci_seance_id
      const response = await lmsService.hideSeance(id)

      if (response.success) {
        toast.success('Séance masquée avec succès')
        // Retourner à la page précédente
        router.back()
      }
    } catch (err) {
      console.error('[SeanceDetails] Erreur masquage séance:', err)
      toast.error(messageDe(err))
    }
  }

  // #283 : délègue au formatter canonique (repli local conservé).
  function formatTime(isoTimestamp) {
    return fmtTime(isoTimestamp, { fallback: 'Non défini' })
  }

  // #882 : la salle de CETTE séance se ferme (fin de la visio, 404 `visio_ended`, ou départ) : la fiche relit l'état
  // réel, sans quoi elle restait sur « COURS EN DIRECT » et « Rejoindre le cours ». La séance est reconnue par son
  // identifiant local ou KLASSCI ; ni une autre séance, ni l'ouverture de la salle ne relancent rien.
  const visioStore = useVisioStore()
  const estCetteSeance = (id) => [seanceId.value, seance.value?.id, seance.value?.klassci_seance_id]
    .some((candidat) => candidat != null && String(candidat) === String(id))
  watch(() => visioStore.activeSeanceId, (apres, avant) => {
    if (avant != null && apres == null && estCetteSeance(avant)) void loadSeanceDetails({ silencieux: true })
  })

  onMounted(() => {
    loadSeanceDetails()
    // Polling pour vérifier le statut de la room (optionnel)
    // this.startRoomStatusPolling()
  })

  return {
    loading, error, canRetry, seance, visio, participants, roomActive, joiningVisio, demarrageEnCours, erreurDeDemarrage,
    erreurDeConnexion,
    recordingActionLoading, recordingPolling,
    seanceId, user, isTeacher, isStudent, canManageRecording, recordingProviderEnabled,
    loadSeanceDetails, startVisio, joinVisio,
    startRecording, stopRecording, hideSeance, formatDate, formatTime
  }
}

import { ref, reactive, computed, onMounted } from 'vue'
import { useTrackedVisioJoin } from '@/composables/useTrackedVisioJoin'
import { lmsService } from '@/services/lms'
import { fetchTeacherMatieres } from '@/services/teacherReferentials'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/composables/useToast'
import { normalizeError } from '@/services/errorHandler'
import { estPannePassagere } from '@/utils/pannePassagere'
import { readCache, writeCache, clearCache } from '@/services/cache'
import { TEACHER_MATIERES_CACHE } from '@/constants/cacheKeys'
import { confirmVisioAction } from '@/services/visioFeedback'
// #28 : logique métier pure extraite (testée dans tests/unit/seances.test.js)
import { filterSeances, computeSeancesStats } from '@/utils/seances'
import { extractList } from '@/utils/apiList'
import { isTeacher } from '@/constants/roles'
import { displayMessage } from '@/services/displayMessage'

/**
 * Couche données/logique de la vue TeacherSeances (#H6 ≤300).
 *
 * Chargement séances/matières (cache `teacher_seances` / `TEACHER_MATIERES_CACHE` +
 * rafraîchissement en arrière-plan), filtres, statistiques (logique pure #28) et
 * actions visio (activer/démarrer/désactiver/rejoindre/terminer).
 */
export function useTeacherSeances() {
  const seances = ref([])
  const matieres = ref([])
  const loading = ref(true)
  const error = ref(null)
  // Un nouvel essai seulement sur une panne passagère (5xx, 429, réseau) : un refus définitif ne se
  // lève pas en réessayant (lot « retour honnête », 10/11).
  const canRetry = ref(true)
  const actionLoading = ref(null)
  // #814 : le refus d'un démarrage, PAR séance, lu sous son bouton (R2) et non dans le bandeau de la page.
  const erreursDeDemarrage = ref({})

  const { joinTrackedVisio } = useTrackedVisioJoin('Enseignant')

  // Get current user (#19 : via store, plus de localStorage('user'))
  const currentUser = useAuthStore().currentUser
  const isEnseignant = isTeacher(currentUser)

  // Filters
  const filters = reactive({
    matiere_id: '',
    visio_status: '',
    period: 'all',
    type: ''
  })

  // Computeds délégués à la logique pure extraite (#28)
  const filteredSeances = computed(() => filterSeances(seances.value, filters, matieres.value))

  const stats = computed(() => computeSeancesStats(seances.value))

  // Load seances with cache
  async function loadSeances() {
    // Check cache first
    const cachedData = readCache('teacher_seances')
    if (cachedData !== null) {
      console.log('[CACHE] Utilisation du cache séances')
      seances.value = cachedData
      loading.value = false
      // Refresh in background
      refreshInBackground()
      return
    }

    // Load from API
    loading.value = true
    error.value = null
    canRetry.value = true

    try {
      console.log('[API] Chargement séances enseignant...')
      const response = await lmsService.getMyTeachingSeances()

      console.log('[API] Réponse séances:', response)
      seances.value = extractList(response)

      // Save to cache
      writeCache('teacher_seances', seances.value)

      console.log(`[SUCCESS] ${seances.value.length} séance(s) chargée(s)`)
    } catch (err) {
      console.error('[ERREUR] Chargement séances:', err)
      error.value = displayMessage(err, 'Impossible de charger les séances.')
      canRetry.value = estPannePassagere(err)
    } finally {
      loading.value = false
    }
  }

  // Refresh in background
  async function refreshInBackground() {
    try {
      console.log('[BACKGROUND] Rafraîchissement des séances...')
      const response = await lmsService.getMyTeachingSeances()
      seances.value = extractList(response)

      writeCache('teacher_seances', seances.value)

      console.log('[BACKGROUND] Séances rafraîchies')
    } catch (err) {
      console.warn('[BACKGROUND] Erreur rafraîchissement:', err)
    }
  }

  // Load matières with cache
  async function loadMatieres() {
    const cachedData = readCache(TEACHER_MATIERES_CACHE)
    if (cachedData !== null) {
      console.log('[CACHE] Utilisation du cache matières')
      matieres.value = cachedData
      return
    }

    try {
      console.log('[API] Chargement matières...')
      // #315 : source + forme canoniques (getMatieres, partagées avec
      // useTeacherEvaluations/Lessons) au lieu de getTeacherDashboard().matieres,
      // pour que la clé partagée `TEACHER_MATIERES_CACHE` reste cohérente.
      matieres.value = await fetchTeacherMatieres()

      writeCache(TEACHER_MATIERES_CACHE, matieres.value)

      console.log('[SUCCESS] Matières chargées')
    } catch (err) {
      console.error('[ERREUR] Chargement matières:', err)
    }
  }

  // Apply filters
  function applyFilters() {
    console.log('[FILTERS] Filtres appliqués:', filters)
  }

  // Reset filters
  function resetFilters() {
    filters.matiere_id = ''
    filters.visio_status = ''
    filters.period = 'all'
    filters.type = ''
    console.log('[FILTERS] Filtres réinitialisés')
  }

  // Visio actions
  async function handleActivateVisio(seance) {
    if (actionLoading.value) return

    actionLoading.value = seance.id

    try {
      console.log('[VISIO] Activation visio pour séance:', seance.id)
      const response = await lmsService.activateVisio(seance.id)

      console.log('[VISIO] Visio activée:', response)

      // Invalidate cache and reload
      clearCache('teacher_seances')
      await loadSeances()
    } catch (err) {
      console.error('[ERREUR] Activation visio:', err)
      // Une action en échec : son motif ; Réessayer ne relancerait que la liste, pas l'action.
      error.value = displayMessage(err, 'Erreur lors de l\'activation de la visio')
      canRetry.value = false
    } finally {
      actionLoading.value = null
    }
  }

  async function handleDeactivateVisio(seance) {
    if (actionLoading.value) return

    if (!await confirmVisioAction('Voulez-vous vraiment désactiver la visioconférence ?', {
      variant: 'danger',
    })) {
      return
    }

    actionLoading.value = seance.id

    try {
      console.log('[VISIO] Désactivation visio pour séance:', seance.id)
      const response = await lmsService.deactivateVisio(seance.id)

      console.log('[VISIO] Visio désactivée:', response)

      // Invalidate cache and reload
      clearCache('teacher_seances')
      await loadSeances()
    } catch (err) {
      console.error('[ERREUR] Désactivation visio:', err)
      // Une action en échec : son motif ; Réessayer ne relancerait que la liste, pas l'action.
      error.value = displayMessage(err, 'Erreur lors de la désactivation de la visio')
      canRetry.value = false
    } finally {
      actionLoading.value = null
    }
  }

  async function handleStartVisio(seance) {
    if (actionLoading.value) return

    actionLoading.value = seance.id
    erreursDeDemarrage.value = { ...erreursDeDemarrage.value, [seance.id]: null }

    try {
      console.log('[VISIO] Démarrage visio pour séance:', seance.id)
      const response = await lmsService.startVisio(seance.id)

      console.log('[VISIO] Visio démarrée:', response)

      // Invalidate cache and reload
      clearCache('teacher_seances')
      await loadSeances()
    } catch (err) {
      console.error('[ERREUR] Démarrage visio:', err)
      // Le motif sous le bouton de CETTE séance (409 `visio_consignee`, `seance_past`…), pas dans le bandeau.
      erreursDeDemarrage.value = {
        ...erreursDeDemarrage.value, [seance.id]: displayMessage(err, 'Erreur lors du démarrage de la visio'),
      }
    } finally {
      actionLoading.value = null
    }
  }

  async function handleJoinVisio(seance) {
    try {
      console.log('[VISIO] Rejoindre visio:', seance.id)

      await joinTrackedVisio(seance, {
        displayName: currentUser?.name || 'Enseignant',
      })

      console.log('[VISIO] Visio rejointe dans la salle embarquée (présence suivie)')

      // Rafraîchir les séances pour mettre à jour le compteur de participants
      clearCache('teacher_seances')
      loadSeances()
    } catch (error) {
      console.error('[ERREUR] Join visio:', error)
      toast.error(displayMessage(error, normalizeError(error).userMessage))
    }
  }

  async function handleEndVisio(seance) {
    if (actionLoading.value) return

    if (!await confirmVisioAction('Voulez-vous vraiment terminer cette visioconférence ?', {
      confirmLabel: 'Terminer',
      variant: 'danger',
    })) {
      return
    }

    actionLoading.value = seance.id

    try {
      console.log('[VISIO] Fin visio pour séance:', seance.id)
      const response = await lmsService.endVisio(seance.id)

      console.log('[VISIO] Visio terminée:', response)

      // Invalidate cache and reload
      clearCache('teacher_seances')
      await loadSeances()
    } catch (err) {
      console.error('[ERREUR] Fin visio:', err)
      // Une action en échec : son motif ; Réessayer ne relancerait que la liste, pas l'action.
      error.value = displayMessage(err, 'Erreur lors de la terminaison de la visio')
      canRetry.value = false
    } finally {
      actionLoading.value = null
    }
  }

  // formatDate/formatTime : déplacés dans SeanceCard (#28).

  onMounted(() => {
    loadMatieres()
    loadSeances()
  })

  return {
    seances, matieres, loading, error, canRetry, actionLoading, erreursDeDemarrage, isEnseignant,
    filters, filteredSeances, stats,
    loadSeances, applyFilters, resetFilters,
    handleActivateVisio, handleDeactivateVisio, handleStartVisio,
    handleJoinVisio, handleEndVisio,
  }
}

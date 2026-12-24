import { ref, reactive, computed, onMounted } from 'vue'
import { useTrackedVisioJoin } from '@/composables/useTrackedVisioJoin'
import { useDemarrerEtEntrer } from '@/composables/useDemarrerEtEntrer'
import { lmsService } from '@/services/lms'
import { fetchTeacherMatieres } from '@/services/teacherReferentials'
import { useAuthStore } from '@/stores/auth'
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
  // #857 : aussi le refus d'une ENTRÉE (après un démarrage, ou par « Rejoindre »), lu à côté du bouton.
  const erreursDeDemarrage = ref({})
  // #857 : l'entrée en vol, PAR séance (« Ouverture de la visio… ») ; distincte d'actionLoading, qui tient « Terminer ».
  const entreeEnCours = ref(null)

  const { joinTrackedVisio } = useTrackedVisioJoin('Enseignant')
  const { demarrerEtEntrer } = useDemarrerEtEntrer({ repli: 'Erreur lors du démarrage de la visio' })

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

  /** #857 : le motif (ou null) lu à côté du bouton de CETTE séance, jamais dans le bandeau ni un toast. */
  const retenirLeMotif = (seanceId, motif) => {
    erreursDeDemarrage.value = { ...erreursDeDemarrage.value, [seanceId]: motif }
  }

  // #857 : la liste relue SANS être vidée ; `loadSeances` passerait `loading` à vrai : liste démontée, position perdue.
  function relireSansVider() {
    clearCache('teacher_seances')
    return refreshInBackground()
  }

  /**
   * « Démarrer maintenant » (#857) : démarrer PUIS entrer ; la salle (VisioRoom, à la racine) s'ouvre au premier plan.
   * Le motif d'un refus (409 `visio_consignee`, `seance_past`…, ou de l'entrée) se lit sous le bouton de la séance.
   * La liste est relue dans tous les cas : un démarrage réussi suivi d'une entrée refusée montre la carte « en direct ».
   */
  async function handleStartVisio(seance) {
    if (actionLoading.value) return
    actionLoading.value = seance.id
    retenirLeMotif(seance.id, null)
    try {
      await demarrerEtEntrer(seance.id)
    } catch (err) {
      console.error('[ERREUR] Démarrage visio:', err)
      retenirLeMotif(seance.id, displayMessage(err, 'Erreur lors du démarrage de la visio'))
    } finally {
      actionLoading.value = null
    }
    await relireSansVider()
  }

  /** « Rejoindre » (#857) : l'entrée en vol se dit sur le bouton ; son refus, à côté de lui. */
  async function handleJoinVisio(seance) {
    if (entreeEnCours.value) return
    entreeEnCours.value = seance.id
    retenirLeMotif(seance.id, null)
    try {
      await joinTrackedVisio(seance, { displayName: currentUser?.name || 'Enseignant' })
      // Le compteur de participants de la carte, relu sans vider la liste.
      void relireSansVider()
    } catch (error) {
      console.error('[ERREUR] Join visio:', error)
      retenirLeMotif(seance.id, displayMessage(error, normalizeError(error).userMessage))
    } finally {
      entreeEnCours.value = null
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
    seances, matieres, loading, error, canRetry, actionLoading, erreursDeDemarrage, entreeEnCours, isEnseignant,
    filters, filteredSeances, stats,
    loadSeances, applyFilters, resetFilters,
    handleActivateVisio, handleDeactivateVisio, handleStartVisio,
    handleJoinVisio, handleEndVisio,
  }
}

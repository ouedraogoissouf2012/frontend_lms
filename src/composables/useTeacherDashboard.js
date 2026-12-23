import { VALEUR_ABSENTE } from '@/constants/valeursAbsentes'
import { ref, onMounted } from 'vue'
import { toast } from '@/composables/useToast'
import { formatDateLong } from '@/utils/formatters'
import { useRouter } from 'vue-router'
import { auth, dashboard as dashboardService } from '@/services/api'
import { klassciService } from '@/services/klassci'
import lmsService from '@/services/lms'
import { clearCache, readCache, writeCache } from '@/services/cache'
import {
  buildTeacherDashboardFallback,
  deriveTeacherCounters,
  hasDashboardContent,
  normalizeTeacherDashboard,
  normalizeTeacherDashboardPayload,
} from '@/utils/teacherDashboard'
import { prochainesSeancesMesurees } from '@/utils/teacherDashboardCounts'

const CACHE_NAME = 'teacher_dashboard'

/**
 * Couche données du dashboard enseignant (#H11 ≤300) : utilisateur courant +
 * dashboard KLASSCI (matières/classes/évaluations/statistiques) avec cache,
 * navigation vers une matière et formatage de date. La vue ne fait que câbler.
 */
export function useTeacherDashboard() {
  const router = useRouter()

  const user = ref(null)
  const dashboardData = ref(null)
  const loading = ref(false)
  const error = ref(null)

  /**
   * Compteurs du LMS, ou `null` s'il n'a pas répondu. Source COMPLÉMENTAIRE :
   * son échec ne doit pas vider l'écran.
   */
  async function compteursLocaux() {
    try {
      const reponse = await dashboardService.getTeacherDashboard()
      return reponse?.data ?? null
    } catch {
      return null
    }
  }

  /**
   * Greffe les quatre indicateurs SUR le bloc `statistiques`, sans écraser ce
   * que KLASSCI y met déjà (`heures`, `evaluations`) : l'ajout est additif,
   * aucun consommateur existant n'est déplacé.
   */
  function avecCompteurs(data, brut, local) {
    return {
      ...data,
      // La carte « Séances à venir » lit la liste MESURÉE (règle d'origine), ou `null` (« — »).
      prochaines_seances: prochainesSeancesMesurees(brut),
      statistiques: { ...(data.statistiques ?? {}), ...deriveTeacherCounters(brut, local) },
    }
  }

  async function loadFallbackDashboard() {
    const brutLocal = await dashboardService.getTeacherDashboard().catch(() => null)
    const localDashboard = normalizeTeacherDashboardPayload(brutLocal)
    if (hasDashboardContent(localDashboard)) return localDashboard
    // Ses compteurs (le total de leçons du LMS) servent au repli au lieu d'être jetés.
    return await buildTeacherDashboardFallback(lmsService, user.value, brutLocal?.data ?? null)
  }

  async function loadDashboard(forceRefresh = false) {
    // Vérifier le cache si pas de force refresh
    if (!forceRefresh) {
      const data = normalizeTeacherDashboard(readCache(CACHE_NAME))
      if (hasDashboardContent(data)) {
        dashboardData.value = data
        return
      }
      clearCache(CACHE_NAME)
    }

    loading.value = true
    error.value = null

    try {
      // Les deux sources en parallèle : le référentiel académique est chez
      // KLASSCI, mais `lessons` est une table du LMS — la lui demander ne
      // pouvait qu'échouer. L'échec du LMS ne fait pas échouer l'écran : ses
      // compteurs deviennent « non mesurés », rendus « — ». L'échec de KLASSCI,
      // lui, remonte : l'avaler afficherait un écran entièrement à zéro sans
      // rien dire, soit le défaut qu'on corrige (#371).
      const [brut, local] = await Promise.all([
        klassciService.getTeacherDashboard(),
        compteursLocaux(),
      ])

      const data = normalizeTeacherDashboard(brut)
      if (hasDashboardContent(data)) {
        dashboardData.value = avecCompteurs(data, brut, local)
        writeCache(CACHE_NAME, dashboardData.value)
        return
      }

      const apiFallback = await loadFallbackDashboard()
      dashboardData.value = hasDashboardContent(apiFallback) ? apiFallback : data
      if (hasDashboardContent(dashboardData.value)) {
        writeCache(CACHE_NAME, dashboardData.value)
      }
    } catch (err) {
      const cachedFallback = normalizeTeacherDashboard(readCache(CACHE_NAME))
      if (hasDashboardContent(cachedFallback)) {
        dashboardData.value = normalizeTeacherDashboard(cachedFallback)
        error.value = null
        return
      }

      const apiFallback = await loadFallbackDashboard()
      dashboardData.value = apiFallback
      if (hasDashboardContent(apiFallback)) {
        writeCache(CACHE_NAME, apiFallback)
      }
      error.value = null
    } finally {
      loading.value = false
    }
  }

  // #283 : délègue au formatter canonique ; #855 : la date d'une évaluation absente se dit.
  function formatDate(dateString) {
    return formatDateLong(dateString, { fallback: VALEUR_ABSENTE.dateNonFixee })
  }

  function navigateToMatiere(matiere) {
    // L'id peut arriver sous plusieurs formes selon la source (KLASSCI/LMS).
    const matiereId = matiere.matiere_id || matiere.id || matiere.matiere?.id

    if (matiereId) {
      router.push({
        name: 'matiere-details',
        params: { id: matiereId }
      })
    } else {
      // Erreur de NAVIGATION, pas de chargement : un toast, et le tableau de bord reste à l'écran
      // (« Erreur de chargement » le remplaçait, avec un Réessayer qui n'y pouvait rien).
      toast.error('Impossible de naviguer vers cette matière')
    }
  }

  onMounted(() => {
    user.value = auth.getUser()

    // Charger le dashboard KLASSCI
    loadDashboard()
  })

  return {
    user, dashboardData, loading, error,
    loadDashboard, formatDate, navigateToMatiere,
  }
}

import { VALEUR_ABSENTE } from '@/constants/valeursAbsentes'
import { ref, computed, onMounted } from 'vue'
import { klassciService } from '@/services/klassci'
import { readCache, writeCache } from '@/services/cache'
import { getVisioRoomId } from '@/constants/visio'
import { useVisioStore } from '@/stores/visio'
import { notifyVisioError } from '@/services/visioFeedback'
import { extractList } from '@/utils/apiList'
import { statutSeance, libelleStatutSeance, finEstimee } from '@/utils/seanceStatut'
import { invalidResponseError, messageDe } from '@/services/errorHandler'
import { bornesDeLaReponse } from '@/utils/datesAVenir'

/**
 * Couche données d'AdminVisio (#G1 ≤300) : dérive les visioconférences depuis les
 * séances KLASSCI (filtre visio_enabled), gère filtres (période/statut/recherche),
 * stats, statut temporel et formats, avec cache + rafraîchissement en arrière-plan.
 * La vue ne fait plus que câbler les composants de présentation.
 */
export function useAdminVisio() {
  const loading = ref(true)
  const error = ref(null)
  const visioconferences = ref([])
  // Les séances ont-elles été lues au moins une fois (réseau ou cache) ? Sinon les
  // compteurs ne sont pas mesurés : « — », pas quatre 0 sous un refus.
  const mesure = ref(false)
  // #871 (VIS01) : les bornes que le serveur a lues pour la dernière liste reçue (`meta`), ou null.
  const bornes = ref(null)

  const filters = ref({
    days: '7',
    status: '',
    search: ''
  })

  // Stats computées
  const stats = computed(() => {
    if (!mesure.value) return { active: null, scheduled: null, completed: null, total: null }
    const allVisio = visioconferences.value
    return {
      active: allVisio.filter(v => v.status === 'active').length,
      scheduled: allVisio.filter(v => v.status === 'scheduled').length,
      completed: allVisio.filter(v => v.status === 'completed').length,
      total: allVisio.length
    }
  })

  // Filtrage des visioconférences
  const filteredVisioconferences = computed(() => {
    let result = visioconferences.value

    // Filtre par statut
    if (filters.value.status) {
      result = result.filter(v => v.status === filters.value.status)
    }

    // Filtre par recherche
    if (filters.value.search) {
      const search = filters.value.search.toLowerCase()
      result = result.filter(v =>
        (v.matiere || '').toLowerCase().includes(search) ||
        (v.classe || '').toLowerCase().includes(search) ||
        (v.enseignant || '').toLowerCase().includes(search)
      )
    }

    return result
  })

  async function loadVisioconferences() {
    loading.value = true
    error.value = null

    try {
      // Tenter de charger depuis le cache
      const cached = readCache('admin_visio')
      if (cached) {
        console.log('[CACHE] Visioconférences admin chargées depuis le cache')
        processVisioData(cached)
        loading.value = false
        refreshInBackground()
        return
      }

      // Charger depuis l'API - utiliser getSeances et filtrer celles avec visio_enabled
      const response = await klassciService.getSeances({
        days: filters.value.days
      })

      if (response.success) {
        const seances = extractList(response)
        processVisioData(seances)
        bornes.value = bornesDeLaReponse(response)

        // Mettre en cache
        writeCache('admin_visio', seances)
      } else {
        // Jamais le texte du serveur à l'écran (D0) : message du catalogue.
        throw invalidResponseError('GET /lms/seances/upcoming sans success')
      }
    } catch (err) {
      console.error('❌ Erreur chargement visioconférences:', err)
      error.value = messageDe(err)
    } finally {
      loading.value = false
    }
  }

  function processVisioData(seances) {
    mesure.value = true
    // Transformer les séances en données de visioconférence
    visioconferences.value = seances
      .filter(s => s.visio_enabled)
      .map(s => {
        const roomId = getVisioRoomId(s)
        return {
          id: s.id,
          // #855 : une valeur absente reste nulle ; la grille (VisioGrid) la dit en français.
          matiere: s.matiere?.nom || null,
          classe: s.classe?.name || null,
          enseignant: `${s.enseignant?.nom || ''} ${s.enseignant?.prenom || ''}`.trim() || null,
          date_debut: s.date_debut,
          date_fin: s.date_fin,
          // Lecture honnête : la grille dit « fin estimée » quand la fin n'est pas mesurée.
          heure_fin_estimee: finEstimee(s),
          status: getSeanceStatus(s),
          room_id: roomId,
          room_name: s.room_name || roomId,
          // Défaut déjà présent : la clé lue n'existait pas, le nombre n'était jamais dit. Inconnu → null.
          participants_count: s.visio_participants_count ?? s.visio?.participants_count ?? s.participants_count ?? null
        }
      })
  }

  async function refreshInBackground() {
    try {
      const response = await klassciService.getSeances({
        days: filters.value.days
      })

      if (response.success) {
        const seances = extractList(response)
        processVisioData(seances)
        bornes.value = bornesDeLaReponse(response)

        writeCache('admin_visio', seances)
        console.log('[CACHE] Visioconférences admin rafraîchies en arrière-plan')
      }
    } catch (err) {
      console.warn('[CACHE] Erreur rafraîchissement:', err)
    }
  }

  function refreshData() {
    loadVisioconferences()
  }

  function filterVisioconferences() {
    // Le filtrage est géré par le computed filteredVisioconferences
  }

  // Lecture honnête : la règle partagée (utils/seanceStatut) ; jamais « Terminée » sur une fin estimée.
  function getSeanceStatus(seance) {
    return statutSeance(seance)
  }

  function getStatusLabel(status) {
    return libelleStatutSeance(status)
  }

  function formatDate(dateString) {
    if (!dateString) return VALEUR_ABSENTE.dateNonFixee
    const date = new Date(dateString)
    return date.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })
  }

  function formatTime(dateString) {
    if (!dateString) return VALEUR_ABSENTE.heureNonFixee
    const date = new Date(dateString)
    return date.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  // #310 : l'admin entre comme l'enseignant et l'élève depuis #673, par la salle EMBARQUÉE : `visioStore.joinVisio`
  // obtient le jeton du serveur (le serveur visio exige une authentification ; `window.open` sans jeton était refusé).
  // Un refus du serveur (`actor_not_authorized`, avant lms_backend#1102) est DIT par le catalogue, jamais levé.
  async function joinVisio(visio) {
    if (visio?.id == null) {
      notifyVisioError(null, 'Séance de la visio introuvable.')
      return
    }
    try {
      // Le store au moment de l'entrée (et non au montage) : l'écran se monte sans lui.
      await useVisioStore().joinVisio(visio.id)
    } catch (error) {
      notifyVisioError(error, "Impossible d'ouvrir la salle de visioconférence.")
    }
  }

  onMounted(() => {
    loadVisioconferences()
  })

  return {
    loading, error, visioconferences, filters, bornes,
    stats, filteredVisioconferences,
    loadVisioconferences, refreshData, filterVisioconferences,
    getStatusLabel, formatDate, formatTime,
    joinVisio,
  }
}

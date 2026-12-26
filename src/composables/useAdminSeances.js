import { ref, computed, onMounted } from 'vue'
import { klassciService } from '@/services/klassci'
import { extractList } from '@/utils/apiList'
import { useCachedResource } from '@/composables/useCachedResource'
import { refusMotive, messageForReason } from '@/services/errorHandler'
import lmsService from '@/services/lms'
import { confirmerLaProgrammation, notifyVisioSuccess, notifyVisioError } from '@/services/visioFeedback'
import { displayMessage } from '@/services/displayMessage'
import { userError } from '@/utils/userError'
import { bornesDeLaReponse } from '@/utils/datesAVenir'

/**
 * Couche données d'AdminSeances (#G1 ≤300) : charge les séances de visioconférence
 * (avec cache + rafraîchissement en arrière-plan), les enseignants et les classes
 * pour les filtres, et expose les filtres + actions. La vue ne fait plus que câbler.
 *
 * #224/#315 : le schéma cache + revalidation d'arrière-plan des séances est porté
 * par `useCachedResource`, en mise en cache CONDITIONNELLE — on ne met en cache
 * que lorsqu'AUCUN filtre enseignant/classe n'est actif ; sinon une liste filtrée
 * serait écrite sous la clé partagée puis servie aux vues non filtrées.
 * La clé est de plus SCOPÉE par `days` (`admin_seances_d<days>`) : `days` est un
 * paramètre serveur (envoyé à getSeances) mais n'entre pas dans `noActiveFilter` ;
 * sans scoping, passer de 30 à 7 jours servirait la liste 30 jours périmée sous la
 * même clé. Enseignants et classes (listes de filtres) restent non mis en cache.
 */
export function useAdminSeances() {
  const teachers = ref([])
  const classes = ref([])
  // #871 (SEA03) : les bornes que le serveur a lues pour la dernière liste reçue (`meta`), ou null.
  const bornes = ref(null)

  const filters = ref({
    days: '30',
    teacher_id: '',
    classe_id: '',
    status: '',
    type: ''
  })

  // Le cache n'est valide que pour la liste NON filtrée (par enseignant/classe).
  // #675 : le type filtre au serveur, comme l'enseignant et la classe.
  const noActiveFilter = () => !filters.value.teacher_id && !filters.value.classe_id && !filters.value.type

  /**
   * Récupère les séances selon les filtres courants. Rejette (avec `userMessage`)
   * sur `success:false` ou erreur réseau, pour que `useCachedResource` renseigne
   * `error` en conservant l'affichage précédent.
   */
  async function fetchSeances() {
    let response
    try {
      response = await klassciService.getSeances({
        days: filters.value.days,
        teacher_id: filters.value.teacher_id,
        classe_id: filters.value.classe_id,
        ...(filters.value.type && { type: filters.value.type })
      })
    } catch (err) {
      // Le message posé par l'intercepteur, sinon la catégorie du statut, sinon le repli du front :
      // jamais le message technique de l'erreur (D0).
      err.userMessage = displayMessage(err, 'Impossible de charger les séances')
      throw err
    }

    if (!response.success) {
      // Atteint seulement sur un 2xx (le rejet HTTP est relancé plus haut) : la règle commune.
      const refus = refusMotive(response)
      throw userError(refus.motif ?? 'Impossible de charger les séances', { definitif: refus.definitif })
    }

    bornes.value = bornesDeLaReponse(response)
    return extractList(response)
  }

  const { data, loading, error, canRetry, load } = useCachedResource(
    () => `admin_seances_d${filters.value.days}`,
    fetchSeances,
    { cacheable: noActiveFilter }
  )

  const seances = computed(() => data.value ?? [])

  async function loadTeachers() {
    try {
      const response = await klassciService.getTeachers()
      teachers.value = response || []
    } catch (err) {
      console.error('❌ Erreur chargement enseignants:', err)
    }
  }

  async function loadClasses() {
    try {
      const classesData = await klassciService.getClasses()
      classes.value = classesData || []
    } catch (err) {
      console.error('❌ Erreur chargement classes:', err)
    }
  }

  // Appelée au montage ET à chaque changement de filtre (SeancesFilters @change).
  function loadSeances() {
    return load()
  }

  // #794 : la promesse dit quand la liste est rechargée (la séance créée y est alors mise en évidence).
  function refreshData() {
    return Promise.all([load(), loadTeachers(), loadClasses()])
  }

  // #582 : l'admin programme la visio comme le coordinateur (VisioManager) : même confirmation, toggle-visio.
  // La garde back l'admet pour l'admin d'école après lms_backend#1102 ; avant, son refus est dit par le catalogue.
  async function enableVisio(seance) {
    // #871-b (VIS02/VIS04) : la confirmation montre la séance (titre, classe, créneau, responsable, démarrage).
    if (!await confirmerLaProgrammation(seance)) return
    try {
      const response = await lmsService.toggleVisio(seance.id, true, 'jitsi')
      if (!response?.success) throw userError(messageForReason(response?.reason) ?? 'La visio n’a pas pu être programmée')
      notifyVisioSuccess('Visioconférence programmée.')
      refreshData()
    } catch (error) {
      notifyVisioError(error, 'La visio n’a pas pu être programmée')
    }
  }

  onMounted(() => {
    // Les séances sont déjà chargées par useCachedResource (`immediate` par défaut) ;
    // on ne complète ici que les listes de filtres (enseignants/classes) — rappeler
    // load() ici déclencherait un SECOND chargement des séances au montage.
    loadTeachers()
    loadClasses()
  })

  return {
    loading, error, canRetry, seances, teachers, classes, filters, bornes,
    loadSeances, refreshData, enableVisio,
  }
}

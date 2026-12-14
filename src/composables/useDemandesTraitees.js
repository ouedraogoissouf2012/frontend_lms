import { ref } from 'vue'
import { extractList } from '@/utils/apiList'
import { schoolRequestsService } from '@/services/schoolRequests'

/**
 * #781 (D3) — les demandes d'ouverture déjà tranchées, pour savoir où l'on en est APRÈS la décision : validées (avec
 * l'état de l'envoi du lien) ou refusées (avec le motif).
 *
 * Un statut par lecture : c'est le contrat paginé du serveur (lms#1882). Fusionner deux listes paginées serait faux dès
 * la page 2.
 */
export function useDemandesTraitees() {
  const statut = ref('validee')
  const lignes = ref([])
  const loading = ref(false)
  const error = ref('')
  const page = ref(1)
  const lastPage = ref(1)
  // Chaque lecture porte un numéro : une réponse arrivée après un changement de statut ne s'affiche pas sous l'autre.
  let derniere = 0

  async function charger(cible = 1) {
    const numero = ++derniere
    const demande = statut.value
    loading.value = true
    error.value = ''
    try {
      const response = await schoolRequestsService.traitees(demande, cible)
      if (numero !== derniere) return false
      lignes.value = extractList(response)
      page.value = response?.meta?.current_page ?? cible
      lastPage.value = response?.meta?.last_page ?? 1
      return true
    } catch (err) {
      if (numero !== derniere) return false
      error.value = err?.userMessage || 'Impossible de charger les demandes traitées.'
      lignes.value = []
      return false
    } finally {
      if (numero === derniere) loading.value = false
    }
  }

  /** Change de statut, et relit sa première page. */
  function choisir(nouveau) {
    statut.value = nouveau
    lignes.value = []
    return charger(1)
  }

  return { statut, lignes, loading, error, page, lastPage, charger, choisir }
}

import { computed, ref, watch } from 'vue'
import { trainingSessionsService } from '@/services/trainingSessions'
import { extractList } from '@/utils/apiList'

/**
 * L'état vide de la liste des sessions (#867-b, CL05 appliqué à Sessions) : `null` (rien à dire, ou pas encore su),
 * `sans-session` ou `archivees-masquees` (SessionsEtatVide).
 *
 * Case « archivées » décochée (le défaut, #611), une liste vide ne dit pas si l'école n'a AUCUNE session ou si toutes
 * sont archivées : le serveur ne rend pas leur nombre. Une seule lecture tranche, la première page AVEC les archivées
 * (`?archivees=1`, lms_backend#1208), et seulement quand la liste est vide. Une lecture qui échoue ne prouve aucune
 * absence : l'écran garde alors le message prudent des archivées masquées. Une réponse dépassée est ignorée.
 *
 * @param {{ periodes: import('vue').Ref<object[]>, loading: import('vue').Ref<boolean>,
 *   error: import('vue').Ref<string>, voirArchivees: import('vue').Ref<boolean> }} liste l'état de la liste
 */
export function useEtatVideDesSessions({ periodes, loading, error, voirArchivees }) {
  // null : pas encore su ; true : des sessions archivées existent ; false : l'école n'a aucune session.
  const archiveesExistent = ref(null)
  let derniere = 0

  async function sonder() {
    const numero = ++derniere
    archiveesExistent.value = null
    try {
      const reponse = await trainingSessionsService.list(1, { archivees: true })
      if (numero === derniere) archiveesExistent.value = extractList(reponse).length > 0
    } catch {
      if (numero === derniere) archiveesExistent.value = false
    }
  }

  const listeVide = computed(() => !loading.value && !error.value && periodes.value.length === 0)

  // Chaque chargement fait passer la liste par « non vide » (loading) : une liste relue vide est donc sondée à nouveau.
  watch(listeVide, (vide) => {
    if (vide && !voirArchivees.value) sonder()
  })

  const etat = computed(() => {
    if (!listeVide.value) return null
    if (voirArchivees.value) return 'sans-session'
    if (archiveesExistent.value === null) return null
    return archiveesExistent.value ? 'archivees-masquees' : 'sans-session'
  })

  return { etat }
}

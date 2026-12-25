import { inject, watch } from 'vue'
import { CLE_ENTREE_EN_VISIO } from '@/composables/useEntreeEnVisio'
import { fermeApresLEntree, fermeLaFenetre } from '@/utils/actionsDuCalendrier'

/**
 * #883 — la fenêtre d'un événement du calendrier : une entrée en visio la garde ouverte (attente et refus sous le
 * bouton, `EventDetailActions`), et la ferme sur une entrée réussie ; toute autre action la ferme aussitôt.
 *
 * @param {import('vue').Ref<object|null>} selectedEvent l'événement ouvert (`null` : fenêtre fermée)
 * @returns {(action: { type: string }) => void} à appeler après l'émission de l'action
 */
export function useFenetreDEvenement(selectedEvent) {
  const entree = inject(CLE_ENTREE_EN_VISIO, null)
  watch(() => entree?.attente ?? null, (attente, avant) => {
    if (fermeApresLEntree(avant, attente, entree?.erreur ?? null)) selectedEvent.value = null
  })

  return (action) => {
    if (fermeLaFenetre(action?.type)) selectedEvent.value = null
  }
}

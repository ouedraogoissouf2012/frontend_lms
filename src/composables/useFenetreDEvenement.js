import { inject, watch } from 'vue'
import { CLE_ENTREE_EN_VISIO } from '@/composables/useEntreeEnVisio'
import { evenementRelu, fermeApresLEntree, fermeLaFenetre } from '@/utils/actionsDuCalendrier'

/**
 * #883 — la fenêtre d'un événement du calendrier : une entrée en visio la garde ouverte (attente et refus sous le
 * bouton, `EventDetailActions`), et la ferme sur une entrée réussie ; toute autre action la ferme aussitôt.
 *
 * #906 — à chaque rechargement du calendrier, la fenêtre ouverte relit SON événement : après un démarrage réussi suivi
 * d'une entrée coupée, elle dit la séance en direct et propose « Rejoindre la visio », plus « Programmée ».
 *
 * @param {import('vue').Ref<object|null>} selectedEvent l'événement ouvert (`null` : fenêtre fermée)
 * @param {import('vue').Ref<object[]>} events les événements du calendrier, remplacés à chaque chargement
 * @returns {(action: { type: string }) => void} à appeler après l'émission de l'action
 */
export function useFenetreDEvenement(selectedEvent, events) {
  const entree = inject(CLE_ENTREE_EN_VISIO, null)
  watch(() => entree?.attente ?? null, (attente, avant) => {
    if (fermeApresLEntree(avant, attente, entree?.erreur ?? null)) selectedEvent.value = null
  })
  watch(events, (liste) => {
    if (selectedEvent.value) selectedEvent.value = evenementRelu(selectedEvent.value, liste)
  })

  return (action) => {
    if (fermeLaFenetre(action?.type)) selectedEvent.value = null
  }
}

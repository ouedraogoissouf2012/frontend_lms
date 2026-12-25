import lmsService from '@/services/lms'
import { useAuthStore } from '@/stores/auth'
import { useVisioStore } from '@/stores/visio'
import { requireVisioRoomId } from '@/constants/visio'
import { messageForReason } from '@/services/errorHandler'
import { userError } from '@/utils/userError'

/**
 * Démarrer la visio d'une séance PUIS y entrer, en un geste (#794, partagé par #857).
 *
 * L'entrée est ce qui rend la suite visible : `joinVisio` pose la configuration de salle du store, et `VisioRoom`,
 * monté à la racine (App.vue), l'ouvre au premier plan (`position: fixed`), quel que soit le défilement de la page.
 *
 * - Un démarrage refusé (`success` différent de `true`) lève le motif du catalogue, ou le repli de l'appelant.
 * - La garde de salle passe AVANT `join`, qui écrit déjà la présence : une séance sans salle échoue ici (#469).
 * - Les stores sont lus à l'appel, pas à la création : le composable se crée dans `setup` sans exiger Pinia.
 * - Rend la réponse du démarrage (#883) : l'appelant rafraîchit sa vue avec ce que le serveur a écrit.
 *
 * @param {{ repli: string, nomParDefaut?: string }} options
 */
export function useDemarrerEtEntrer({ repli, nomParDefaut = 'Enseignant' }) {
  async function demarrerEtEntrer(seanceId) {
    const resultat = await lmsService.startVisio(seanceId)
    if (resultat?.success !== true) throw userError(messageForReason(resultat?.reason) ?? repli)
    requireVisioRoomId(resultat.data)
    const auth = useAuthStore()
    const nom = auth.currentUser?.name ?? auth.user?.name ?? nomParDefaut
    await useVisioStore().joinVisio(seanceId, { displayName: nom, prejoinDisabled: true })
    return resultat
  }

  return { demarrerEtEntrer }
}

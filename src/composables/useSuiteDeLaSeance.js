import { ref, computed } from 'vue'
import lmsService from '@/services/lms'
import { useAuthStore } from '@/stores/auth'
import { useVisioStore } from '@/stores/visio'
import { hasRole, ROLES } from '@/constants/roles'
import { requireVisioRoomId } from '@/constants/visio'
import { messageForReason } from '@/services/errorHandler'
import { displayMessage } from '@/services/displayMessage'
import { userError } from '@/utils/userError'
import { formatTime } from '@/utils/formatters'

/** La visio s'ouvre 15 min avant le début : la règle du serveur (`FenetreVisio::AVANT_MINUTES`). */
const OUVERTURE_AVANT_LE_DEBUT_MS = 15 * 60 * 1000

export const MESSAGES_SUITE = Object.freeze({
  parLEnseignant: 'La visio sera démarrée par l’enseignant.',
  activationEchouee: 'La visio n’a pas pu être activée.',
  demarrageEchoue: 'La visio n’a pas pu démarrer.',
})

/**
 * #794 (remarque n° 11) — ce qui suit la création d'une séance, dans la même fenêtre (ARRÊT 1 validé).
 *
 * - « Activer la visio maintenant » est cochée par défaut.
 * - « Démarrer la visio » ouvre la salle en un clic : activer, démarrer, entrer. Il est offert au rôle qui anime la
 *   visio (`visio.animer` du serveur : enseignant et coordinateur), à partir de 15 min avant le début. Avant, une
 *   phrase dit à partir de quelle heure. Pour l'admin, qui n'anime pas, elle dit qui démarre.
 * - « Terminer » active la visio si la case est cochée.
 * - L'activation passe par la route de chaque rôle, comme son écran : `activate-visio` pour l'enseignant,
 *   `toggle-visio` pour le coordinateur et la gestion. Aucun contrat serveur n'est changé.
 * - Un refus se lit sous le bouton (R2) ; le serveur reste juge (R4) : la règle des 15 min n'est qu'une prévention,
 *   lue à l'ouverture de l'étape, et son refus (409 `seance_past`…) s'affiche tel quel.
 * - Un envoi à la fois : un double clic n'active ni ne démarre deux fois.
 *
 * @param {{ getSeance: () => ({ id: number, date_seance?: string }|null) }} options la séance créée
 */
export function useSuiteDeLaSeance({ getSeance }) {
  const auth = useAuthStore()
  const visioStore = useVisioStore()

  const activerLaVisio = ref(true)
  const envoi = ref(false)
  const erreur = ref(null)

  const animeLaVisio = computed(() => hasRole(auth.user, [ROLES.ENSEIGNANT, ROLES.COORDINATEUR]))
  const ouverture = computed(() => {
    const debut = new Date(getSeance()?.date_seance ?? '')
    return Number.isNaN(debut.getTime()) ? null : new Date(debut.getTime() - OUVERTURE_AVANT_LE_DEBUT_MS)
  })
  // Un début illisible n'empêche rien : le bouton reste, et le serveur tranche.
  const lHeureLePermet = () => ouverture.value === null || Date.now() >= ouverture.value.getTime()

  const demarrable = computed(() => activerLaVisio.value && animeLaVisio.value && lHeureLePermet())
  const mention = computed(() => {
    if (!activerLaVisio.value || demarrable.value) return null
    if (!animeLaVisio.value) return MESSAGES_SUITE.parLEnseignant
    return `La visio pourra démarrer à partir de ${formatTime(ouverture.value)}.`
  })

  async function activer(seanceId) {
    const reponse = hasRole(auth.user, ROLES.ENSEIGNANT)
      ? await lmsService.activateVisio(seanceId)
      : await lmsService.toggleVisio(seanceId, true, 'jitsi')
    if (reponse?.success !== true) throw userError(messageForReason(reponse?.reason) ?? MESSAGES_SUITE.activationEchouee)
  }

  async function demarrerEtEntrer(seanceId) {
    const resultat = await lmsService.startVisio(seanceId)
    if (resultat?.success !== true) throw userError(messageForReason(resultat?.reason) ?? MESSAGES_SUITE.demarrageEchoue)
    // Garde AVANT `join`, qui écrit déjà la présence : une séance sans salle échoue ici (#469).
    requireVisioRoomId(resultat.data)
    const nom = auth.currentUser?.name ?? auth.user?.name ?? 'Enseignant'
    await visioStore.joinVisio(seanceId, { displayName: nom, prejoinDisabled: true })
  }

  /** Lance une étape ; vrai si elle a abouti. Le refus est retenu pour être lu sous le bouton. */
  async function executer(etape, repli) {
    const seanceId = getSeance()?.id
    if (envoi.value || !seanceId) return false
    envoi.value = true
    erreur.value = null
    try {
      await etape(seanceId)
      return true
    } catch (err) {
      erreur.value = displayMessage(err, repli)
      return false
    } finally {
      envoi.value = false
    }
  }

  /** « Terminer » : active la visio si la case est cochée. Vrai si l'on peut revenir à la liste. */
  const terminer = () => executer(async (id) => { if (activerLaVisio.value) await activer(id) }, MESSAGES_SUITE.activationEchouee)

  /** « Démarrer la visio » : activer, démarrer, entrer. Vrai si la salle est ouverte. */
  const demarrer = () => executer(async (id) => {
    await activer(id)
    await demarrerEtEntrer(id)
  }, MESSAGES_SUITE.demarrageEchoue)

  return { activerLaVisio, envoi, erreur, demarrable, mention, terminer, demarrer }
}

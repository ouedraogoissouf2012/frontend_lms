import { computed, ref } from 'vue'
import lmsService from '@/services/lms'
import { PAROLE_DONNEE, PAROLE_NON_DONNEE, REFUS_DE_PAROLE } from '@/constants/moderationEnSalle'

/**
 * #897 — « Donner la parole », réservé au modérateur pendant l'enregistrement (décision du user, lms_backend#1917).
 *
 * Les micros des apprenants sont coupés pendant l'enregistrement. Le modérateur ne rend la parole qu'à un apprenant qui
 * a accordé Captation ET Diffusion : la liste de ceux-là (`apprenants_pouvant_parler`) vient du statut, et elle seule
 * décide du bouton. Le geste appelle `POST …/recording/intervenants`, qui revérifie et consigne l'apprenant comme
 * intervenant : ses retraits ultérieurs masqueront la vidéo comme ceux de l'enseignant (lms#1922).
 *
 * LIMITE DÉCLARÉE (lms_backend#1925) : le micro s'active ensuite à la main dans la liste des participants de la salle.
 *
 * @param {{
 *   getSeanceId: () => (number|string|null),
 *   pouvantParler: import('vue').Ref<number[]>,
 *   service?: object,
 * }} options
 */
export function useParoleEnSalle({ getSeanceId, pouvantParler, service = lmsService }) {
  const apprenants = ref([])
  /** Par compte : `{ envoi, donnee, message, refus }`. */
  const etats = ref({})

  const lignes = computed(() => apprenants.value.map((a) => ({
    userId: a.user_id,
    nom: a.nom,
    peutParler: (pouvantParler.value ?? []).includes(a.user_id),
  })))

  async function charger() {
    const seanceId = getSeanceId()
    if (!seanceId) return
    try {
      const reponse = await service.getIntervenantsVisio(seanceId)
      const liste = reponse?.data?.apprenants
      apprenants.value = Array.isArray(liste) ? liste : []
    } catch (error) {
      console.error('[ParoleEnSalle] Apprenants de la salle illisibles :', error)
      apprenants.value = []
    }
  }

  async function donner(userId) {
    const seanceId = getSeanceId()
    const ligne = lignes.value.find((l) => l.userId === userId)
    if (!seanceId || !ligne?.peutParler || etats.value[userId]?.envoi) return

    poser(userId, { envoi: true, donnee: false, message: null, refus: false })
    try {
      await service.donnerLaParole(seanceId, userId)
      poser(userId, { envoi: false, donnee: true, message: PAROLE_DONNEE, refus: false })
    } catch (error) {
      console.error('[ParoleEnSalle] Parole refusée :', error)
      const motif = error?.response?.data?.reason
      const message = typeof motif === 'string' && Object.hasOwn(REFUS_DE_PAROLE, motif) ? REFUS_DE_PAROLE[motif] : PAROLE_NON_DONNEE
      poser(userId, { envoi: false, donnee: false, message, refus: true })
    }
  }

  function poser(userId, etat) {
    etats.value = { ...etats.value, [userId]: etat }
  }

  return { lignes, etats, charger, donner }
}

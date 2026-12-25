import { computed, ref } from 'vue'
import lmsService from '@/services/lms'
import {
  LECTURE_DE_LA_SALLE_MS, PAROLE_DONNEE, PAROLE_DONNEE_MICRO_DEMANDE, PAROLE_NON_DONNEE, REFUS_DE_PAROLE,
} from '@/constants/moderationEnSalle'

/**
 * #897 — « Donner la parole », réservé au modérateur pendant l'enregistrement (décision du user, lms_backend#1917).
 *
 * Les micros des apprenants sont coupés pendant l'enregistrement. Le modérateur ne rend la parole qu'à un apprenant qui
 * a accordé Captation ET Diffusion : la liste de ceux-là (`apprenants_pouvant_parler`) vient du statut, et elle seule
 * décide du bouton. Le geste appelle `POST …/recording/intervenants`, qui revérifie et consigne l'apprenant comme
 * intervenant : ses retraits ultérieurs masqueront la vidéo comme ceux de l'enseignant (lms#1922).
 *
 * #912 : la parole consignée, la salle demande au participant de l'apprenant d'ouvrir son micro (`askToUnmute`). Le
 * participant est celui dont l'identité porte le compte (`userContext.id`) ; introuvable, la salle illisible ou muette,
 * la parole reste donnée et le micro s'active à la main dans la liste des participants (phrase de repli).
 *
 * @param {{
 *   getSeanceId: () => (number|string|null),
 *   pouvantParler: import('vue').Ref<number[]>,
 *   service?: object,
 *   salle?: { participants: () => Promise<object[]>, executer: (nom: string, ...args: unknown[]) => boolean } | null,
 * }} options
 */
export function useParoleEnSalle({ getSeanceId, pouvantParler, service = lmsService, salle = null }) {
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
    } catch (error) {
      console.error('[ParoleEnSalle] Parole refusée :', error)
      const motif = error?.response?.data?.reason
      const message = typeof motif === 'string' && Object.hasOwn(REFUS_DE_PAROLE, motif) ? REFUS_DE_PAROLE[motif] : PAROLE_NON_DONNEE
      poser(userId, { envoi: false, donnee: false, message, refus: true })
      return
    }
    // Hors du `try` du serveur : un défaut de la salle ne dit jamais « parole non donnée », elle l'est déjà.
    const micro = await demanderLeMicro(salle, userId)
    poser(userId, { envoi: false, donnee: true, message: micro ? PAROLE_DONNEE_MICRO_DEMANDE : PAROLE_DONNEE, refus: false })
  }

  function poser(userId, etat) {
    etats.value = { ...etats.value, [userId]: etat }
  }

  return { lignes, etats, charger, donner }
}

/**
 * #912 — l'identifiant JITSI du participant dont l'identité porte ce compte. `userContext.id` est une chaîne
 * (`presence_identity` écrit le claim du jeton en texte) ; `participants[].id` n'est jamais le compte.
 *
 * @param {object[]} participants
 * @param {number|string} compteId
 * @returns {string|null}
 */
function participantDuCompte(participants, compteId) {
  const compte = String(compteId)
  const trouve = participants.find((p) => p?.userContext?.id != null && String(p.userContext.id) === compte)
  return typeof trouve?.id === 'string' && trouve.id !== '' ? trouve.id : null
}

/**
 * #912 — demande à la salle d'ouvrir le micro du participant de ce compte. Jamais d'exception, jamais d'attente sans fin :
 * la lecture de la salle est bornée (`LECTURE_DE_LA_SALLE_MS`).
 *
 * @returns {Promise<boolean>} vrai si `askToUnmute` est parti vers le bon participant
 */
async function demanderLeMicro(salle, compteId) {
  if (!salle) return false
  let delai
  try {
    const expire = new Promise((resolve) => { delai = setTimeout(() => resolve(null), LECTURE_DE_LA_SALLE_MS) })
    const participants = await Promise.race([salle.participants(), expire])
    const cible = Array.isArray(participants) ? participantDuCompte(participants, compteId) : null
    return cible !== null && salle.executer('askToUnmute', cible) === true
  } catch (error) {
    console.error('[ParoleEnSalle] Participants de la salle illisibles :', error)
    return false
  } finally {
    clearTimeout(delai)
  }
}

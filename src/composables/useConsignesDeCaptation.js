import { computed, ref } from 'vue'
import lmsService from '@/services/lms'
import {
  CONSIGNE_CAMERAS, CONSIGNE_MICROS, CONSIGNE_MICROS_ET_CAMERAS, CONSIGNE_SUIVI,
} from '@/constants/moderationEnSalle'

/**
 * Les consignes servies, et l'ordre de l'IFrame API qui applique chacune : `[clé, commande, argument]`. Démarrer envoie
 * `commande(true, argument)`, défaire `commande(false, argument)`. Vérifié contre l'API déployée
 * (`stable/jitsi-meet_11146`) : `toggleModeration(enabled, mediaType)`, `setFollowMe(value, recorderOnly)`.
 */
const ORDRES = Object.freeze([
  ['couper_micros_apprenants', 'toggleModeration', 'audio'],
  ['couper_cameras_apprenants', 'toggleModeration', 'video'],
  ['enregistreur_suit_l_enseignant', 'setFollowMe', true],
])

/**
 * #897 — l'écran du MODÉRATEUR applique la politique de captation pendant l'enregistrement.
 *
 * ## Pourquoi ici, et pas sur le serveur
 *
 * Jibri filme la page que rend son propre navigateur et enregistre tout ce qu'il entend : aucun réglage du serveur ne
 * choisit qui est capté (lms_backend#1917, ADR-1917-01). Le serveur sert la politique (`config/visio.php`) et ses
 * consignes ; c'est le client du modérateur qui les fait appliquer par la salle — modération audio et vidéo de Jitsi,
 * enregistreur qui suit l'enseignant.
 *
 * ## Ce qui est lu, et quand
 *
 * Sur `recordingStatusChanged` (émis par Jicofo, quel que soit le déclencheur), le modérateur relit `GET …/recording`.
 * Pas la réponse du miroir : `recording/start` est réservé à l'enseignant propriétaire, et la gestion modère aussi.
 * Une consigne à faux n'envoie rien : aucune valeur en dur. À l'arrêt, seul ce qui a été appliqué est défait.
 *
 * Ce code s'exécute dans un gestionnaire d'événement Jitsi : une erreur est tracée, jamais propagée.
 *
 * @param {{
 *   executer: (nom: string, ...args: unknown[]) => boolean,
 *   getSeanceId: () => (number|string|null),
 *   estModerateur: () => boolean,
 *   service?: { getVisioRecording: (id: number|string) => Promise<any> },
 * }} options
 */
export function useConsignesDeCaptation({ executer, getSeanceId, estModerateur, service = lmsService }) {
  const consignes = ref(null)
  const apprenantsPouvantParler = ref([])
  /** Les ordres envoyés au démarrage, à défaire à l'arrêt. */
  let appliques = []
  /** Le dernier état observé : Jitsi republie l'état à chaque arrivée de participant. */
  let etat = null

  const actives = computed(() => consignes.value !== null)
  const phrases = computed(() => phrasesDe(consignes.value))

  async function surStatut(payload) {
    const on = payload?.on
    if (typeof on !== 'boolean' || !estModerateur() || on === etat) return
    etat = on
    if (on) {
      await appliquer()
    } else {
      defaire()
    }
  }

  async function appliquer() {
    const seanceId = getSeanceId()
    if (!seanceId) return
    try {
      const reponse = await service.getVisioRecording(seanceId)
      const servies = reponse?.data?.politique?.pendant_l_enregistrement ?? {}
      const pouvant = reponse?.data?.apprenants_pouvant_parler
      apprenantsPouvantParler.value = Array.isArray(pouvant) ? pouvant : []
      appliques = ORDRES.filter(([cle]) => servies[cle] === true)
        .filter(([, commande, argument]) => executer(commande, true, argument))
      consignes.value = { ...servies }
    } catch (error) {
      console.error('[ConsignesDeCaptation] Politique de captation illisible :', error)
      etat = null
    }
  }

  function defaire() {
    appliques.filter(() => false).forEach(([, commande, argument]) => executer(commande, false, argument))
    oublier()
  }

  function oublier() {
    appliques = []
    consignes.value = null
    apprenantsPouvantParler.value = []
  }

  /** La salle est démontée : rien à défaire dans une salle qui n'existe plus. */
  function reset() {
    oublier()
    etat = null
  }

  return { actives, phrases, apprenantsPouvantParler, surStatut, reset }
}

function phrasesDe(servies) {
  if (!servies) return []
  const micros = servies.couper_micros_apprenants === true
  const cameras = servies.couper_cameras_apprenants === true
  const phrases = []
  if (micros && cameras) phrases.push(CONSIGNE_MICROS_ET_CAMERAS)
  else if (micros) phrases.push(CONSIGNE_MICROS)
  else if (cameras) phrases.push(CONSIGNE_CAMERAS)
  if (servies.enregistreur_suit_l_enseignant === true) phrases.push(CONSIGNE_SUIVI)
  return phrases
}

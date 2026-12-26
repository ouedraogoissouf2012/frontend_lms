import { ref } from 'vue'
import { userError } from '@/utils/userError'
import { loadJitsiExternalApi } from '@/composables/useJitsiExternalApi'
import {
  RECORDING_CONFIRMATION_TIMEOUT_MS,
  VISIO_ROOM_REQUIRED_MESSAGE,
  VISIO_TOKEN_REQUIRED_MESSAGE,
} from '@/constants/visio'
import { jitsiConfigOverwrite } from '@/constants/visioNetwork'

const RECORDING_NOT_CONFIRMED_MESSAGE =
  "L'enregistrement n'a pas été confirmé par le serveur. Il n'a pas démarré : prévenez votre administrateur."

const ROOM_NOT_MOUNTED_MESSAGE = "Aucune salle n'est ouverte."

const ROOM_NOT_JOINED_MESSAGE =
  "La salle n'est pas encore jointe : l'enregistrement pourra démarrer une fois la connexion établie."

const RECORDING_STATUS_EVENT = 'recordingStatusChanged'

// IFrame API (handbook, dev-guide-iframe-events) : l'utilisateur LOCAL a rejoint
// la conférence, ou l'a quittée.
const JOINED_EVENT = 'videoConferenceJoined'
const LEFT_EVENT = 'videoConferenceLeft'

/** Le seul mode que ce produit utilise : Jibri ecrit un fichier. */
const RECORDING_MODE = 'file'

/**
 * Frontière unique du dépôt avec l'IFrame API de Jitsi (#673).
 *
 * ## Pourquoi l'ordre d'enregistrement part d'ici, et pas du backend
 *
 * Seul un client Jitsi authentifié comme modérateur peut demander un
 * enregistrement à Jicofo — et c'est Jicofo qui publie `jibri-recording-status`
 * dans le salon, donc qui affiche le bandeau de consentement à TOUS les
 * participants. Piloter Jibri directement depuis le backend enregistrerait des
 * personnes sans les en informer.
 *
 * ## Pourquoi une promesse plutôt qu'un simple `executeCommand`
 *
 * `executeCommand` ne rend rien et n'échoue jamais : c'est un message posté
 * dans une iframe. Le défaut #673 vient exactement de là — le LMS écrivait
 * « enregistrement en cours » sans que rien ne l'ait confirmé, pendant que
 * Jibri restait `IDLE`. Ici la promesse ne se tient que sur l'événement
 * `recordingStatusChanged` émis par le fournisseur.
 *
 * @param {{ loadExternalApi?: () => Promise<Function>, timeoutMs?: number }} [options]
 */
export function useJitsiRoom({
  loadExternalApi = loadJitsiExternalApi,
  timeoutMs = RECORDING_CONFIRMATION_TIMEOUT_MS,
} = {}) {
  const isRecording = ref(false)
  // Monter l'iframe ne fait pas rejoindre la conférence : la jonction arrive
  // plus tard (réseau lent, autorisation caméra en attente, périphérique pris).
  const isJoined = ref(false)

  let api = null
  /** @type {Array<[string, Function]>} écouteurs posés, pour un détachement exhaustif */
  let attached = []
  /** @type {Array<[string, Function]>} écouteurs demandés avant le montage */
  const requested = []

  function attach(event, handler) {
    api.addListener(event, handler)
    attached.push([event, handler])
  }

  /**
   * Enregistre un écouteur. Utilisable AVANT le montage : les appelants posent
   * leurs gestionnaires de sortie au moment où ils construisent la salle, pas
   * après, sinon un départ immédiat passerait inaperçu.
   */
  function on(event, handler) {
    requested.push([event, handler])
    if (api) attach(event, handler)
  }

  /**
   * @param {object} options
   * @param {object} [options.configOverwrite] configuration Jitsi. Injectée pour
   *   que ce composable ignore l'existence des modes réseau (#328) : il monte
   *   une salle, il ne décide pas de ce qu'elle coûte à l'apprenant.
   */
  async function mount({ domain, roomName, jwt, displayName, parentNode, configOverwrite }) {
    // Valider AVANT d'instancier : une iframe créée puis abandonnée laisse une
    // connexion ouverte et un nœud orphelin dans la page.
    if (!roomName) throw userError(VISIO_ROOM_REQUIRED_MESSAGE)
    if (typeof jwt !== 'string' || jwt.trim() === '') throw userError(VISIO_TOKEN_REQUIRED_MESSAGE)
    if (!parentNode) throw userError(ROOM_NOT_MOUNTED_MESSAGE)

    const JitsiMeetExternalAPI = await loadExternalApi()

    // La configuration vient de `constants/visioNetwork` et de nulle part
    // ailleurs. Sans choix explicite, on retombe sur le profil par défaut — ce
    // qui garde ce composable utilisable seul, en test comme en reprise.
    api = new JitsiMeetExternalAPI(domain, {
      roomName,
      jwt,
      parentNode,
      userInfo: displayName ? { displayName } : undefined,
      configOverwrite: configOverwrite ?? jitsiConfigOverwrite(),
    })

    attach(RECORDING_STATUS_EVENT, (payload) => {
      isRecording.value = payload?.on === true
    })
    attach(JOINED_EVENT, () => { isJoined.value = true })
    attach(LEFT_EVENT, () => { isJoined.value = false })
    requested.forEach(([event, handler]) => attach(event, handler))
  }

  function dispose() {
    if (!api) return
    attached.forEach(([event, handler]) => api.removeListener(event, handler))
    attached = []
    api.dispose()
    api = null
    isRecording.value = false
    isJoined.value = false
  }

  /**
   * Attend que le fournisseur confirme l'état demandé.
   *
   * Le délai de garde est fixé à partir de deux faits mesurés, pas d'une
   * intuition : Jibri a mis 8,3 s puis 23,9 s à démarrer (journaux Jicofo du
   * 2026-08-31), et Jicofo lui-même patiente `pending-timeout = "90 seconds"`
   * (`/run/jicofo/config/jicofo.conf:104`). Conclure à l'échec avant Jicofo
   * ferait enregistrer Jibri sans que le LMS ait rien persisté — précisément
   * l'orphelin que ce chantier doit éviter. Le chemin d'échec normal reste
   * l'événement explicite du fournisseur, bien plus rapide.
   */
  function awaitRecordingState(expectedOn) {
    return new Promise((resolve, reject) => {
      let timer = null

      const settle = (finish) => {
        clearTimeout(timer)
        api?.removeListener(RECORDING_STATUS_EVENT, onStatus)
        attached = attached.filter(([, handler]) => handler !== onStatus)
        finish()
      }

      function onStatus(payload) {
        if (payload?.error) {
          settle(() => reject(new Error(String(payload.error))))
          return
        }
        if (payload?.on === expectedOn) settle(resolve)
      }

      timer = setTimeout(
        () => settle(() => reject(userError(RECORDING_NOT_CONFIRMED_MESSAGE))),
        timeoutMs,
      )
      attach(RECORDING_STATUS_EVENT, onStatus)
    })
  }

  /**
   * L'argument est passe par l'appelant, car l'API externe de Jitsi est
   * ASYMETRIQUE. Verifie dans le bundle deploye (app.bundle.min.js, 9365) :
   *
   *   "start-recording": e => { let t = e.mode, ... }   -> attend un OBJET
   *   "stop-recording":  (e,t) => { if (![FILE, STREAM].includes(e))
   *                        error("Invalid recording mode provided!") }
   *                                                     -> attend une CHAINE
   *
   * Envoyer le meme objet aux deux, comme le faisait ce code, passait
   * `{ mode: 'file' }` la ou une chaine etait attendue : l'arret echouait
   * TOUJOURS. Mesure en production le 2026-09-18 a 09:28:24 ; l'enregistrement
   * ne s'est arrete que parce que l'enseignant a quitte la salle, ce qui a
   * fait couper la session par Jicofo.
   */
  function command(name, expectedOn, argument) {
    if (!api) return Promise.reject(userError(ROOM_NOT_MOUNTED_MESSAGE))
    // #416 — avant la jonction, Jitsi refuse le DÉMARRAGE dans son propre journal
    // (« Conference is not defined ») sans rien émettre : seul le délai de garde
    // aurait conclu, 120 s plus tard. On refuse donc ici, tout de suite. Ce garde
    // est à la frontière : il couvre le bouton ET les commandes publiées au store.
    // L'ARRÊT n'est jamais bloqué — on n'empêche pas d'interrompre une captation.
    if (expectedOn && !isJoined.value) return Promise.reject(userError(ROOM_NOT_JOINED_MESSAGE))
    const confirmed = awaitRecordingState(expectedOn)
    api.executeCommand(name, argument)
    return confirmed
  }

  const startRecording = () => command('startRecording', true, { mode: RECORDING_MODE })
  const stopRecording = () => command('stopRecording', false, RECORDING_MODE)

  /**
   * #897 — une commande de modération, transmise telle quelle (`toggleModeration`, `setFollowMe`). Vérifié contre
   * l'API de la version déployée (`stable/jitsi-meet_11146`, modules/API/API.js) : `'toggle-moderation': (enabled,
   * mediaType)` et `'set-follow-me': (value, recorderOnly)`. Jitsi ne confirme rien, et ignore l'ordre d'un client qui
   * n'est pas modérateur : rendre `false` hors salle suffit à l'appelant.
   *
   * @returns {boolean} vrai si l'ordre est parti vers une salle montée
   */
  function executer(nom, ...args) {
    if (!api) return false
    api.executeCommand(nom, ...args)
    return true
  }

  /**
   * #912 — les participants de la salle principale, tels que l'API les rend. Vérifié contre la version déployée
   * (`stable/jitsi-meet_11146`, breakout-rooms/functions.ts, `getRoomsInfo`) : `{ rooms: [{ isMainRoom, participants:
   * [{ id, userContext }] }] }`. `id` est l'identifiant JITSI ; le compte LMS est dans `userContext.id`, que
   * `presence_identity` recopie du jeton (lms_backend#1925) et qu'un client ne peut pas usurper.
   *
   * @returns {Promise<object[]>} vide hors salle
   */
  async function participants() {
    if (!api || typeof api.getRoomsInfo !== 'function') return []
    const salles = (await api.getRoomsInfo())?.rooms
    const principale = Array.isArray(salles) ? (salles.find((r) => r?.isMainRoom) ?? salles[0]) : null
    return Array.isArray(principale?.participants) ? principale.participants.filter(Boolean) : []
  }

  return { isRecording, isJoined, mount, dispose, on, startRecording, stopRecording, executer, participants }
}

export { RECORDING_NOT_CONFIRMED_MESSAGE, ROOM_NOT_JOINED_MESSAGE, ROOM_NOT_MOUNTED_MESSAGE }

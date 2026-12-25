/**
 * Test du composable useSeanceDetails (#H6) : chargement des détails, rôles
 * (isTeacher/isStudent), formatage date/heure, et garde-fous de joinVisio.
 * Services + router mockés (cf. tests/unit/useAdminUsers.test.js).
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const getSeanceDetails = vi.fn()
const startVisio = vi.fn()
const getVisioRecording = vi.fn()
const startVisioRecording = vi.fn()
const stopVisioRecording = vi.fn()
const hideSeance = vi.fn()
const storeJoinVisio = vi.fn()
const storeStartRoomRecording = vi.fn()
const storeStopRoomRecording = vi.fn()
const confirmDialog = vi.fn()

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: '42' }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), go: vi.fn() })
}))
vi.mock('@/services/lms', () => {
  const def = {
    getSeanceDetails: (...a) => getSeanceDetails(...a),
    startVisio: (...a) => startVisio(...a),
    getVisioRecording: (...a) => getVisioRecording(...a),
    startVisioRecording: (...a) => startVisioRecording(...a),
    stopVisioRecording: (...a) => stopVisioRecording(...a),
    hideSeance: (...a) => hideSeance(...a),
    leaveVisio: vi.fn()
  }
  return { default: def, lmsService: def }
})
let currentUser = { role: 'coordinateur', name: 'Prof X' }
vi.mock('@/services/api', () => ({ auth: { getUser: () => currentUser } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ currentUser }) }))
vi.mock('@/stores/visio', () => ({
  useVisioStore: () => ({
    joinVisio: (...a) => storeJoinVisio(...a),
    // #673 : l'enregistrement se commande depuis la SALLE, plus depuis la base.
    startRoomRecording: (...a) => storeStartRoomRecording(...a),
    stopRoomRecording: (...a) => storeStopRoomRecording(...a),
  })
}))
vi.mock('@/composables/useToast', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('@/services/confirmDialog', () => ({ confirmDialog: (...a) => confirmDialog(...a) }))
vi.mock('@/services/cache', () => ({
  cacheKey: (name) => `${name}_test`,
}))

import { useSeanceDetails } from '@/composables/useSeanceDetails'
import { toast } from '@/composables/useToast'
import { resetVisioConsentForTests, useVisioConsent } from '@/composables/useVisioConsent'

const mountedWrappers = []

async function setup() {
  let api
  const Comp = defineComponent({ setup() { api = useSeanceDetails(); return () => null } })
  mountedWrappers.push(mount(Comp))
  await flushPromises()
  return api
}

describe('useSeanceDetails (#H6)', () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
    localStorage.clear()
    resetVisioConsentForTests()
    useVisioConsent().enregistrer({ captation: true, diffusion: false, reutilisation: false })
    getSeanceDetails.mockReset()
    startVisio.mockReset()
    getVisioRecording.mockReset()
    startVisioRecording.mockReset()
    stopVisioRecording.mockReset()
    hideSeance.mockReset()
    storeJoinVisio.mockReset()
    storeStartRoomRecording.mockReset().mockResolvedValue(undefined)
    storeStopRoomRecording.mockReset().mockResolvedValue(undefined)
    confirmDialog.mockReset()
    confirmDialog.mockResolvedValue(true)
    storeJoinVisio.mockResolvedValue({ success: true })
    getVisioRecording.mockResolvedValue({ success: true, data: { recording: { status: 'ready' } } })
    toast.success.mockClear()
    toast.error.mockClear()
    toast.info.mockClear()
    toast.warning.mockClear()
    currentUser = { role: 'coordinateur', name: 'Prof X' }
  })

  afterEach(() => {
    while (mountedWrappers.length) mountedWrappers.pop().unmount()
  })

  it('charge les détails au montage et expose seance/visio', async () => {
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: {
        seance: { id: 42, matiere: { nom: 'Maths' } },
        visio: { enabled: true, status: 'programmee' },
        participants: { teacher: { nom: 'X' }, students: [], total: 1 }
      }
    })
    const u = await setup()
    expect(getSeanceDetails).toHaveBeenCalledWith(42)
    expect(u.seance.value.matiere.nom).toBe('Maths')
    expect(u.visio.value.enabled).toBe(true)
    expect(u.participants.value.total).toBe(1)
    expect(u.loading.value).toBe(false)
  })

  it('rôles : coordinateur = isTeacher, pas isStudent', async () => {
    getSeanceDetails.mockResolvedValue({ success: false, data: {} })
    const u = await setup()
    expect(u.isTeacher.value).toBe(true)
    expect(u.isStudent.value).toBe(false)
    expect(u.canManageRecording.value).toBe(false)
    expect(u.error.value).toBe('Séance non trouvée')
  })

  it('rôle enseignant : peut gérer l’enregistrement', async () => {
    currentUser = { role: 'enseignant', name: 'Prof X' }
    getSeanceDetails.mockResolvedValue({ success: false, data: {} })
    const u = await setup()
    expect(u.canManageRecording.value).toBe(true)
    expect(u.recordingProviderEnabled.value).toBe(false)
  })

  it('rôle étudiant accentué reconnu, participants par défaut', async () => {
    currentUser = { role: 'étudiant', name: 'Eleve' }
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: { seance: { id: 42 }, visio: null }
    })
    const u = await setup()
    expect(u.isStudent.value).toBe(true)
    expect(u.isTeacher.value).toBe(false)
    expect(u.participants.value).toEqual({ teacher: null, students: [], total: 0 })
  })

  it('formatDate/formatTime : replis « Non défini »', async () => {
    getSeanceDetails.mockResolvedValue({ success: false, data: {} })
    const u = await setup()
    expect(u.formatDate(null)).toBe('Non défini')
    expect(u.formatTime(null)).toBe('Non défini')
  })

  // #857 : le refus se lit à côté de « Rejoindre le cours » (erreurDeConnexion), plus dans un toast.
  it('joinVisio : refuse si visio non active (motif à côté du bouton, pas de crash)', async () => {
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: { seance: { id: 42 }, visio: { enabled: true, status: 'programmee' } }
    })
    const u = await setup()
    await u.joinVisio()
    expect(u.erreurDeConnexion.value).toBe(
      'La visioconférence n\'est pas encore active. Veuillez attendre que l\'enseignant démarre le cours.',
    )
    expect(toast.warning).not.toHaveBeenCalled()
    expect(u.joiningVisio.value).toBe(false)
  })

  it('startVisio : refuse une réponse API sans visio_room_id', async () => {
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: { seance: { id: 42 }, visio: { enabled: true, status: 'programmee', room_id: 'old-room' } }
    })
    startVisio.mockResolvedValue({ success: true, data: {} })
    const u = await setup()
    await u.startVisio()

    expect(storeJoinVisio).not.toHaveBeenCalled()
    // #814 : le refus d'un démarrage se lit SOUS le bouton (R2), plus dans un toast.
    expect(u.erreurDeDemarrage.value).toBe('Identifiant de salle visio introuvable dans la réponse API.')
    expect(toast.error).not.toHaveBeenCalled()
    expect(u.demarrageEnCours.value).toBe(false)
  })

  it('joinVisio : refuse une visio active sans room API', async () => {
    currentUser = { role: 'etudiant', name: 'Eleve' }
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: { seance: { id: 42 }, visio: { enabled: true, status: 'active' } }
    })

    const u = await setup()
    await u.joinVisio()

    expect(storeJoinVisio).not.toHaveBeenCalled()
    // #857 : à côté du bouton, plus dans un toast.
    expect(u.erreurDeConnexion.value).toContain('Identifiant de salle visio')
    expect(toast.error).not.toHaveBeenCalled()
  })

  /**
   * #469 — l'appelant NE construit PLUS l'URL.
   *
   * Elle est bâtie dans le store, à partir de la réponse de `join` : c'est la
   * seule qui porte le jeton d'accès, sans lequel la salle refuse l'entrée.
   * Ces tests vérifiaient auparavant l'URL exacte, y compris le domaine ; le
   * domaine est désormais couvert par V15 de `constants/visio`, et ce qui
   * compte ici est la **délégation** et le nom d'affichage transmis.
   */
  it('startVisio : délègue au store, sans construire d\'URL', async () => {
    vi.stubEnv('VITE_JITSI_DOMAIN', 'visio.ecole.test')
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: { seance: { id: 42 }, visio: { enabled: true, status: 'programmee' } }
    })
    startVisio.mockResolvedValue({ success: true, data: { visio_room_id: 'room-api-start' } })

    const u = await setup()
    await u.startVisio()

    expect(storeJoinVisio).toHaveBeenCalledWith(
      42,
      expect.objectContaining({ displayName: 'Prof X' }),
    )
    // Aucune URL ne doit transiter par le store : la seconde donnée est un
    // objet d'options, jamais une chaîne.
    expect(typeof storeJoinVisio.mock.calls[0][1]).toBe('object')
  })

  /**
   * #906 — un démarrage RÉUSSI suivi d'une entrée coupée : la séance est désormais en direct, et la fiche doit le dire.
   * Avant, seule une entrée réussie relisait la séance : la fiche restait « Programmée » et proposait encore de démarrer.
   * La relecture est silencieuse (#882) : ni chargeur plein écran, ni page d'erreur, le motif reste sous le bouton.
   */
  describe('startVisio — la fiche relit la séance après une entrée coupée (#906)', () => {
    const PROGRAMMEE = { success: true, data: { seance: { id: 42 }, visio: { enabled: true, status: 'programmee' } } }
    const EN_DIRECT = {
      success: true,
      data: { seance: { id: 42 }, visio: { enabled: true, status: 'active', window: { is_accessible: true } } },
    }
    const COUPURE = 'Connexion à la visio impossible. Vérifiez votre réseau.'

    beforeEach(() => {
      startVisio.mockResolvedValue({ success: true, data: { visio_room_id: 'room-906' } })
      storeJoinVisio.mockRejectedValue(Object.assign(new Error('Network Error'), { userMessage: COUPURE }))
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    it('démarrage réussi, entrée coupée : la fiche relit la séance, en direct, le motif sous « Rejoindre le cours »', async () => {
      getSeanceDetails.mockResolvedValueOnce(PROGRAMMEE).mockResolvedValue(EN_DIRECT)
      const u = await setup()

      await u.startVisio()

      expect(getSeanceDetails).toHaveBeenCalledTimes(2)
      expect(u.visio.value.status).toBe('active')
      expect(u.roomActive.value).toBe(true)
      // En direct, la fiche montre « Rejoindre le cours » : le motif de l'entrée coupée se lit sous CE bouton.
      expect(u.erreurDeConnexion.value).toBe(COUPURE)
      expect(u.erreurDeDemarrage.value).toBeNull()
      expect(u.error.value).toBeNull()
      expect(u.loading.value).toBe(false)
    })

    it('la relecture échoue aussi : la fiche reste affichée, le motif sous le bouton, aucune page d’erreur', async () => {
      getSeanceDetails.mockResolvedValueOnce(PROGRAMMEE).mockRejectedValue(new Error('Network Error'))
      const u = await setup()

      await u.startVisio()

      expect(getSeanceDetails).toHaveBeenCalledTimes(2)
      expect(u.seance.value).toEqual({ id: 42 })
      // Toujours « Programmée » à l'écran : le motif reste sous « Démarrer le cours ».
      expect(u.erreurDeDemarrage.value).toBe(COUPURE)
      expect(u.error.value).toBeNull()
    })
  })

  it('joinVisio : délègue au store, sans construire d\'URL', async () => {
    vi.stubEnv('VITE_JITSI_DOMAIN', 'visio.ecole.test')
    currentUser = { role: 'etudiant', name: 'Eleve Test' }
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: {
        seance: { id: 42 },
        visio: { enabled: true, status: 'active', visio_room_id: 'room-api-join' }
      }
    })

    const u = await setup()
    await u.joinVisio()

    expect(storeJoinVisio).toHaveBeenCalledWith(
      42,
      expect.objectContaining({ displayName: 'Eleve Test' }),
    )
    expect(typeof storeJoinVisio.mock.calls[0][1]).toBe('object')
  })

  // #429 : le refus s'affiche par le catalogue (userMessage posé par l'intercepteur),
  // jamais par le texte du serveur ni par un catalogue local de quatre motifs.
  // #857 : le motif est lu à côté du bouton (erreurDeConnexion), plus dans un toast.
  it('joinVisio refusé : le motif porte le message du catalogue, pas le texte serveur', async () => {
    currentUser = { role: 'etudiant', name: 'Eleve Test' }
    getSeanceDetails.mockResolvedValue({ success: true, data: { seance: { id: 42 }, visio: { enabled: true, status: 'active', visio_room_id: 'room-api' } } })
    const refus = Object.assign(new Error('HTTP 403'), {
      response: { status: 403, data: { success: false, message: 'texte serveur', reason: 'no_classe_id' } },
      userMessage: 'Message du catalogue pour ce motif.',
    })
    storeJoinVisio.mockRejectedValue(refus)
    const u = await setup()
    await u.joinVisio()
    expect(u.erreurDeConnexion.value).toBe('Message du catalogue pour ce motif.')
    expect(u.erreurDeConnexion.value).not.toContain('texte serveur')
    expect(toast.error).not.toHaveBeenCalled()
  })

  // D17 (invariant await) : un 2ᵉ clic pendant le join en vol écrirait une 2ᵉ présence.
  it('joinVisio : un second appel pendant le premier n’envoie rien', async () => {
    currentUser = { role: 'etudiant', name: 'Eleve Test' }
    getSeanceDetails.mockResolvedValue({ success: true, data: { seance: { id: 42 }, visio: { enabled: true, status: 'active', visio_room_id: 'room-api' } } })
    let resoudre
    storeJoinVisio.mockReturnValue(new Promise((r) => { resoudre = r }))
    const u = await setup()
    const premier = u.joinVisio()
    await Promise.resolve()
    await u.joinVisio()
    expect(storeJoinVisio).toHaveBeenCalledTimes(1)
    resoudre({ success: true })
    await premier
  })

  it('startRecording : refuse si la séance visio n’est pas active', async () => {
    vi.stubEnv('VITE_VISIO_RECORDING_ENABLED', 'true')
    currentUser = { role: 'enseignant', name: 'Prof X' }
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: { seance: { id: 42 }, visio: { enabled: true, status: 'programmee' } }
    })

    const u = await setup()
    await u.startRecording()

    expect(startVisioRecording).not.toHaveBeenCalled()
    expect(toast.warning).toHaveBeenCalledWith(
      "L'enregistrement est disponible uniquement pendant une séance active.",
      'Visio',
    )
  })

  it('startRecording : refuse si aucun provider recording n’est activé', async () => {
    currentUser = { role: 'enseignant', name: 'Prof X' }
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: { seance: { id: 42 }, visio: { enabled: true, status: 'active' } }
    })

    const u = await setup()
    await u.startRecording()

    expect(startVisioRecording).not.toHaveBeenCalled()
    expect(confirmDialog).not.toHaveBeenCalled()
    expect(toast.warning).toHaveBeenCalledWith(
      "L'enregistrement n'est pas activé sur cette plateforme.",
      'Visio',
    )
  })

  it('startRecording : respecte un signal backend provider false', async () => {
    vi.stubEnv('VITE_VISIO_RECORDING_ENABLED', 'true')
    currentUser = { role: 'enseignant', name: 'Prof X' }
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: {
        seance: { id: 42 },
        visio: { enabled: true, status: 'active', recording_provider_enabled: false }
      }
    })

    const u = await setup()
    expect(u.recordingProviderEnabled.value).toBe(false)
    await u.startRecording()

    expect(startVisioRecording).not.toHaveBeenCalled()
    expect(toast.warning).toHaveBeenCalledWith(
      "L'enregistrement n'est pas activé sur cette plateforme.",
      'Visio',
    )
  })

  it('startRecording : commande la salle, jamais le backend', async () => {
    vi.stubEnv('VITE_VISIO_RECORDING_ENABLED', 'true')
    currentUser = { role: 'enseignant', name: 'Prof X' }
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: { seance: { id: 42 }, visio: { enabled: true, status: 'active' } }
    })
    startVisioRecording.mockResolvedValue({
      success: true,
      data: { recording: { status: 'recording' } }
    })
    getVisioRecording.mockResolvedValue({
      success: true,
      data: { recording: { status: 'recording' } }
    })

    const u = await setup()
    await u.startRecording()

    expect(confirmDialog).toHaveBeenCalled()
    // #673 : l'ordre part vers la salle, et le backend n'est JAMAIS appele en
    // direct — c'est cet appel direct qui creait l'enregistrement fantome.
    expect(storeStartRoomRecording).toHaveBeenCalledTimes(1)
    expect(startVisioRecording).not.toHaveBeenCalled()
    // L'etat affiche est RELU cote serveur, jamais deduit de l'ordre.
    expect(getVisioRecording).toHaveBeenCalledWith(42)
    expect(u.visio.value.recording.status).toBe('recording')
    expect(toast.success).toHaveBeenCalledWith('Enregistrement démarré.', 'Visio')
  })

  it('stopRecording : commande la salle, jamais le backend', async () => {
    vi.stubEnv('VITE_VISIO_RECORDING_ENABLED', 'true')
    currentUser = { role: 'enseignant', name: 'Prof X' }
    getSeanceDetails.mockResolvedValue({
      success: true,
      data: {
        seance: { id: 42 },
        visio: { enabled: true, status: 'active', recording: { status: 'recording' } }
      }
    })
    stopVisioRecording.mockResolvedValue({
      success: true,
      data: { recording: { status: 'processing' } }
    })
    getVisioRecording.mockResolvedValue({
      success: true,
      data: { recording: { status: 'processing' } }
    })

    const u = await setup()
    await u.stopRecording()

    expect(confirmDialog).toHaveBeenCalled()
    expect(storeStopRoomRecording).toHaveBeenCalledTimes(1)
    expect(stopVisioRecording).not.toHaveBeenCalled()
    expect(getVisioRecording).toHaveBeenCalledWith(42)
    expect(u.visio.value.recording.status).toBe('processing')
    expect(toast.success).toHaveBeenCalledWith("Arrêt de l'enregistrement demandé.", 'Visio')
  })
})

// Lot « retour honnête » (instruction des rouges du 10/11) : erreurs telles que l'intercepteur les rend.
// Le 401 `klassci_token_missing` est un refus DÉFINITIF (lot 3d, école autonome) ; le 500 une panne.
const PIEGE_SERVEUR = 'Texte serveur, jamais affiché'
const refusDefinitif = () => Object.assign(new Error('HTTP 401'), {
  response: { status: 401, data: { success: false, message: PIEGE_SERVEUR, reason: 'klassci_token_missing' } },
  userMessage: "Aucun accès KLASSCI n'est enregistré pour ce compte : les données qui en proviennent ne peuvent pas être affichées.",
})
const pannePassagere = () => Object.assign(new Error('HTTP 500'), {
  response: { status: 500, data: { message: PIEGE_SERVEUR } },
  userMessage: 'Une erreur est survenue côté serveur. Veuillez réessayer plus tard.',
})
const MOTIF_JETON = "Aucun accès KLASSCI n'est enregistré pour ce compte : les données qui en proviennent ne peuvent pas être affichées."

describe('useSeanceDetails — le motif d’un refus est dit, Réessayer seulement sur une panne', () => {
  it('refus définitif (401 jeton KLASSCI) : le motif, pas un texte générique ; pas de Réessayer', async () => {
    getSeanceDetails.mockRejectedValue(refusDefinitif())
    const u = await setup()
    expect(u.error.value).toBe(MOTIF_JETON)
    expect(u.canRetry.value).toBe(false)
  })

  it('panne passagère (500) : Réessayer reste offert ; jamais le texte du serveur', async () => {
    getSeanceDetails.mockRejectedValue(pannePassagere())
    const u = await setup()
    expect(u.canRetry.value).toBe(true)
    expect(u.error.value).not.toContain(PIEGE_SERVEUR)
  })
})

// Revue de #517 : les transitions réelles, sur la MÊME instance (canRetry démarre vrai : un test isolé
// « panne → vrai » ne prouvait rien).
describe('useSeanceDetails — canRetry suit le dernier chargement', () => {
  it('refus, puis rechargement réussi : le bouton revient ; refus puis panne : il revient aussi', async () => {
    getSeanceDetails.mockRejectedValue(refusDefinitif())
    const u = await setup()
    expect(u.canRetry.value).toBe(false)
    getSeanceDetails.mockRejectedValue(pannePassagere())
    await u.loadSeanceDetails()
    expect(u.canRetry.value).toBe(true)
    getSeanceDetails.mockRejectedValue(refusDefinitif())
    await u.loadSeanceDetails()
    getSeanceDetails.mockResolvedValue({ success: true, data: { seance: { id: 42 }, visio: null, participants: null } })
    await u.loadSeanceDetails()
    expect(u.canRetry.value).toBe(true)
    expect(u.error.value).toBeNull()
  })

  it('séance non trouvée (réponse sans succès) : pas de Réessayer', async () => {
    getSeanceDetails.mockResolvedValue({ success: false, data: {} })
    const u = await setup()
    expect(u.error.value).toBe('Séance non trouvée')
    expect(u.canRetry.value).toBe(false)
  })
})

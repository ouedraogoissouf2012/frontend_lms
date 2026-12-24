/**
 * #857 (remarque n° 7 du test 2) — « Démarrer maintenant » mène DIRECTEMENT à la suite, sans défiler.
 *
 * Avant : sur « Mes séances », le démarrage n'entrait pas dans la salle (start sans join), puis rechargeait la liste en
 * passant `loading` à vrai : la liste était démontée, la position perdue, et la suite se trouvait plus bas, hors de vue.
 * Attendu (ARRÊT 1 validé) : un clic démarre ET entre (la salle, montée à la racine, s'ouvre au premier plan) ; la liste
 * est relue sans être vidée ; l'attente se dit à l'endroit du bouton ; un échec se lit à côté du bouton, jamais dans un
 * toast. Même règle pour « Rejoindre » sur la carte et pour « Rejoindre le cours » sur la fiche de séance.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, watch } from 'vue'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({
  getMyTeachingSeances: vi.fn(), startVisio: vi.fn(), joinVisio: vi.fn(), joinTrackedVisio: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
  user: { id: 1, role: 'enseignant', name: 'Awa Koné' },
}))
vi.mock('@/services/lms', () => {
  const service = {
    getMyTeachingSeances: (...a) => m.getMyTeachingSeances(...a),
    startVisio: (...a) => m.startVisio(...a),
    activateVisio: vi.fn(), deactivateVisio: vi.fn(), endVisio: vi.fn(),
  }
  return { default: service, lmsService: service }
})
vi.mock('@/services/teacherReferentials', () => ({ fetchTeacherMatieres: vi.fn().mockResolvedValue([]) }))
vi.mock('@/services/cache', () => ({ readCache: () => null, writeCache: vi.fn(), clearCache: vi.fn() }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ currentUser: m.user, user: m.user }) }))
vi.mock('@/stores/visio', () => ({ useVisioStore: () => ({ joinVisio: (...a) => m.joinVisio(...a) }) }))
vi.mock('@/composables/useToast', () => ({ toast: m.toast }))
vi.mock('@/composables/useTrackedVisioJoin', () => ({
  useTrackedVisioJoin: () => ({ joinTrackedVisio: (...a) => m.joinTrackedVisio(...a) }),
}))

import { useTeacherSeances } from '@/composables/useTeacherSeances'
import DemarrerLaVisio from '@/components/visio/DemarrerLaVisio.vue'
import SeanceCardActions from '@/components/seances/SeanceCardActions.vue'
import SeanceDetailsVisio from '@/components/seances/SeanceDetailsVisio.vue'

const PASSEE = 'Cette séance est passée : elle est verrouillée (ni modification, ni visio).'
const CATALOGUE = 'Message du catalogue pour ce motif.'
const refus = () => Object.assign(new Error('HTTP 403'), {
  response: { status: 403, data: { success: false, message: 'texte serveur', reason: 'no_classe_id' } },
  userMessage: CATALOGUE,
})
const SEANCE = { id: 7, visio: { enabled: true, status: 'programmee' } }

/** Le composable monté, et chaque valeur prise par `loading` APRÈS le premier chargement. */
async function monter() {
  let api
  mount(defineComponent({ setup() { api = useTeacherSeances(); return () => null } }))
  await flushPromises()
  const chargements = []
  watch(api.loading, (v) => chargements.push(v), { flush: 'sync' })
  return { api, chargements }
}

beforeEach(() => {
  for (const k of ['getMyTeachingSeances', 'startVisio', 'joinVisio', 'joinTrackedVisio']) m[k].mockReset()
  for (const f of Object.values(m.toast)) f.mockReset()
  m.getMyTeachingSeances.mockResolvedValue({ data: [SEANCE] })
  m.startVisio.mockResolvedValue({ success: true, data: { visio_room_id: 'lms_abc' } })
  m.joinVisio.mockResolvedValue({ success: true })
  m.joinTrackedVisio.mockResolvedValue({ success: true })
})

describe('#857 — « Démarrer maintenant » sur « Mes séances »', () => {
  it('démarre PUIS entre dans la salle, avec le nom de l’enseignant', async () => {
    const ordre = []
    m.startVisio.mockImplementation(async () => { ordre.push('demarrer'); return { success: true, data: { visio_room_id: 'lms_abc' } } })
    m.joinVisio.mockImplementation(async () => { ordre.push('entrer') })
    const { api } = await monter()
    await api.handleStartVisio(SEANCE)
    expect(ordre).toEqual(['demarrer', 'entrer'])
    expect(m.startVisio).toHaveBeenCalledWith(7)
    expect(m.joinVisio).toHaveBeenCalledWith(7, expect.objectContaining({ displayName: 'Awa Koné', prejoinDisabled: true }))
    expect(api.erreursDeDemarrage.value[7]).toBeNull()
  })

  it('la liste est relue SANS être vidée : `loading` ne repasse jamais à vrai (pas de défilement perdu)', async () => {
    const { api, chargements } = await monter()
    await api.handleStartVisio(SEANCE)
    await flushPromises()
    expect(m.getMyTeachingSeances).toHaveBeenCalledTimes(2)
    expect(chargements).not.toContain(true)
    expect(api.loading.value).toBe(false)
  })

  it('un démarrage refusé (success: false) se lit sous le bouton de CETTE séance, sans entrer', async () => {
    m.startVisio.mockResolvedValue({ success: false, reason: 'seance_past' })
    const { api } = await monter()
    await api.handleStartVisio(SEANCE)
    expect(m.joinVisio).not.toHaveBeenCalled()
    expect(api.erreursDeDemarrage.value[7]).toBe(PASSEE)
    expect(m.toast.error).not.toHaveBeenCalled()
  })

  it('une réponse sans salle s’arrête AVANT join (qui écrit la présence, #469)', async () => {
    m.startVisio.mockResolvedValue({ success: true, data: {} })
    const { api } = await monter()
    await api.handleStartVisio(SEANCE)
    expect(m.joinVisio).not.toHaveBeenCalled()
    expect(api.erreursDeDemarrage.value[7]).toContain('Identifiant de salle visio')
  })

  it('l’entrée refusée après un démarrage réussi : le motif reste, et la liste est relue (la carte passe « en direct »)', async () => {
    m.joinVisio.mockRejectedValue(refus())
    const { api, chargements } = await monter()
    await api.handleStartVisio(SEANCE)
    await flushPromises()
    expect(api.erreursDeDemarrage.value[7]).toBe(CATALOGUE)
    expect(m.getMyTeachingSeances).toHaveBeenCalledTimes(2)
    expect(chargements).not.toContain(true)
    expect(m.toast.error).not.toHaveBeenCalled()
  })

  it('double clic : un seul démarrage', async () => {
    let liberer
    m.startVisio.mockImplementation(() => new Promise((r) => { liberer = () => r({ success: true, data: { visio_room_id: 'lms_abc' } }) }))
    const { api } = await monter()
    const premier = api.handleStartVisio(SEANCE)
    await api.handleStartVisio(SEANCE)
    liberer()
    await premier
    expect(m.startVisio).toHaveBeenCalledTimes(1)
    expect(m.joinVisio).toHaveBeenCalledTimes(1)
  })
})

describe('#857 — « Rejoindre » sur la carte', () => {
  it('l’entrée en cours est propre à la séance, distincte d’actionLoading', async () => {
    let liberer
    m.joinTrackedVisio.mockImplementation(() => new Promise((r) => { liberer = r }))
    const { api } = await monter()
    const entree = api.handleJoinVisio(SEANCE)
    expect(api.entreeEnCours.value).toBe(7)
    expect(api.actionLoading.value).toBeNull()
    await api.handleJoinVisio(SEANCE)
    expect(m.joinTrackedVisio).toHaveBeenCalledTimes(1)
    liberer({ success: true })
    await entree
    expect(api.entreeEnCours.value).toBeNull()
  })

  it('un refus se lit à côté du bouton de la séance, jamais dans un toast ; la liste n’est pas vidée', async () => {
    m.joinTrackedVisio.mockRejectedValue(refus())
    const { api, chargements } = await monter()
    await api.handleJoinVisio(SEANCE)
    await flushPromises()
    expect(api.erreursDeDemarrage.value[7]).toBe(CATALOGUE)
    expect(m.toast.error).not.toHaveBeenCalled()
    expect(chargements).not.toContain(true)
  })

  it('une entrée réussie relit la liste sans la vider', async () => {
    const { api, chargements } = await monter()
    await api.handleJoinVisio(SEANCE)
    await flushPromises()
    expect(m.getMyTeachingSeances).toHaveBeenCalledTimes(2)
    expect(chargements).not.toContain(true)
  })
})

describe('#857 — l’attente et l’échec à l’endroit du bouton', () => {
  const EN_COURS = { heure_debut: new Date(Date.now() - 600000).toISOString(), heure_fin: new Date(Date.now() + 3600000).toISOString() }

  it('DemarrerLaVisio, en cours : « Démarrage de la visio… », bouton désactivé', () => {
    const w = mount(DemarrerLaVisio, { props: { seance: { visio: { enabled: true, status: 'programmee' }, programmation: EN_COURS }, enCours: true } })
    expect(w.find('button').text()).toBe('Démarrage de la visio…')
    expect(w.find('button').attributes('disabled')).toBeDefined()
  })

  const carteActive = (props = {}) => mount(SeanceCardActions, {
    props: { seance: { id: 9, visio: { enabled: true, status: 'active' }, programmation: EN_COURS }, isEnseignant: true, ...props },
  })
  const bouton = (w, texte) => w.findAll('button').find((b) => b.text().includes(texte))

  it('carte « en direct » : le refus de l’entrée sous « Rejoindre », en alerte', () => {
    expect(carteActive({ erreurDeDemarrage: CATALOGUE }).find('[role="alert"]').text()).toBe(CATALOGUE)
    expect(carteActive().find('[role="alert"]').exists()).toBe(false)
  })

  it('carte « en direct », entrée en cours : « Ouverture de la visio… », et « Terminer » garde son libellé', () => {
    const w = carteActive({ entreeEnCours: 9 })
    expect(bouton(w, 'Ouverture de la visio…').attributes('disabled')).toBeDefined()
    expect(bouton(w, 'Terminer')).toBeDefined()
    expect(carteActive({ entreeEnCours: 3 }).text()).not.toContain('Ouverture de la visio…')
  })

  const fiche = (props) => mount(SeanceDetailsVisio, {
    props: { visio: { enabled: true, status: 'active' }, seance: { id: 4, heure_debut: '10:00' }, ...props },
  })

  it('fiche, apprenant : le refus sous « Rejoindre le cours », en alerte', () => {
    expect(fiche({ isStudent: true, erreurDeConnexion: CATALOGUE }).find('[role="alert"]').text()).toBe(CATALOGUE)
  })

  it('fiche, apprenant : « Ouverture de la visio… » pendant l’entrée', () => {
    const w = fiche({ isStudent: true, joiningVisio: true })
    expect(w.find('button').text()).toBe('Ouverture de la visio…')
    expect(w.find('button').attributes('disabled')).toBeDefined()
  })

  // Vu en E2E (téléphone 390) : un refus rendu SOUS un bouton au bas de l'écran tombait sous la barre de navigation
  // fixe. Il prend donc la place du bouton (juste au-dessus) : vu dès que le bouton l'était.
  const precede = (a, b) => Boolean(a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING)

  it('le refus précède le bouton : carte « en direct », fiche, et DemarrerLaVisio', () => {
    const carte = carteActive({ erreurDeDemarrage: CATALOGUE })
    expect(precede(carte.find('[role="alert"]'), bouton(carte, 'Rejoindre'))).toBe(true)
    const f = fiche({ isStudent: true, erreurDeConnexion: CATALOGUE })
    expect(precede(f.find('[role="alert"]'), f.find('button'))).toBe(true)
    const d = mount(DemarrerLaVisio, { props: { seance: { visio: { enabled: true, status: 'programmee' }, programmation: EN_COURS }, erreur: CATALOGUE } })
    expect(precede(d.find('[role="alert"]'), d.find('button'))).toBe(true)
  })

  it('fiche, enseignant ou coordinateur : même règle sur « Rejoindre le cours »', () => {
    const w = fiche({ isTeacher: true, joiningVisio: true, erreurDeConnexion: CATALOGUE })
    expect(bouton(w, 'Ouverture de la visio…').attributes('disabled')).toBeDefined()
    expect(w.find('[role="alert"]').text()).toBe(CATALOGUE)
  })
})

/**
 * #882 — quand la salle d'une séance se ferme (404 `visio_ended`, départ), la fiche de CETTE séance relit son état :
 * elle ne reste plus sur « COURS EN DIRECT » et « Rejoindre le cours ». La relecture est discrète (pas de chargeur
 * plein écran). Elle ne part ni pour une autre séance, ni à l'ouverture de la salle.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, nextTick, reactive } from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const h = vi.hoisted(() => ({ store: null, getSeanceDetails: null }))

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: '42' }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), go: vi.fn() }),
}))
vi.mock('@/services/lms', () => {
  const def = { getSeanceDetails: (...a) => h.getSeanceDetails(...a), leaveVisio: vi.fn() }
  return { default: def, lmsService: def }
})
vi.mock('@/services/api', () => ({ auth: { getUser: () => ({ role: 'etudiant', name: 'Awa' }) } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ currentUser: { role: 'etudiant' } }) }))
vi.mock('@/stores/visio', () => ({ useVisioStore: () => h.store }))
vi.mock('@/composables/useToast', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))
vi.mock('@/services/cache', () => ({ cacheKey: (name) => `${name}_test` }))

import { useSeanceDetails } from '@/composables/useSeanceDetails'

const reponse = (status) => ({
  success: true,
  data: { seance: { id: 42, klassci_seance_id: 9042 }, visio: { enabled: true, status, window: { is_accessible: status === 'active' } } },
})

const montes = []
async function ouvrirLaFiche() {
  let api
  montes.push(mount(defineComponent({ setup() { api = useSeanceDetails(); return () => null } })))
  await flushPromises()
  return api
}

beforeEach(() => {
  h.store = reactive({ activeSeanceId: 42, joinVisio: vi.fn(), startRoomRecording: vi.fn(), stopRoomRecording: vi.fn() })
  h.getSeanceDetails = vi.fn().mockResolvedValueOnce(reponse('active')).mockResolvedValue(reponse('terminee'))
})
afterEach(() => {
  while (montes.length) montes.pop().unmount()
})

describe('#882 — la fiche relit son état quand la salle de sa séance se ferme', () => {
  it('fin de la visio : une seconde lecture, et la fiche dit l’état réel (terminée)', async () => {
    const fiche = await ouvrirLaFiche()
    expect(fiche.visio.value.status).toBe('active')

    h.store.activeSeanceId = null
    await flushPromises()

    expect(h.getSeanceDetails).toHaveBeenCalledTimes(2)
    expect(h.getSeanceDetails).toHaveBeenLastCalledWith(42)
    expect(fiche.visio.value.status).toBe('terminee')
  })

  it('la relecture est discrète : la fiche ne repasse pas par le chargeur plein écran', async () => {
    let finir
    h.getSeanceDetails = vi.fn().mockResolvedValueOnce(reponse('active')).mockImplementation(() => new Promise((r) => { finir = r }))
    const fiche = await ouvrirLaFiche()

    h.store.activeSeanceId = null
    await nextTick()
    await nextTick()
    expect(h.getSeanceDetails).toHaveBeenCalledTimes(2)
    expect(fiche.loading.value).toBe(false)
    expect(fiche.visio.value.status).toBe('active')

    finir(reponse('terminee'))
    await flushPromises()
    expect(fiche.visio.value.status).toBe('terminee')
  })

  it('la séance est aussi reconnue par son identifiant KLASSCI', async () => {
    h.store.activeSeanceId = 9042
    await ouvrirLaFiche()

    h.store.activeSeanceId = null
    await flushPromises()

    expect(h.getSeanceDetails).toHaveBeenCalledTimes(2)
  })

  it('la salle d’une AUTRE séance se ferme : aucune relecture', async () => {
    h.store.activeSeanceId = 7
    await ouvrirLaFiche()

    h.store.activeSeanceId = null
    await flushPromises()

    expect(h.getSeanceDetails).toHaveBeenCalledTimes(1)
  })

  it('la salle s’OUVRE : aucune relecture', async () => {
    h.store.activeSeanceId = null
    await ouvrirLaFiche()

    h.store.activeSeanceId = 42
    await flushPromises()

    expect(h.getSeanceDetails).toHaveBeenCalledTimes(1)
  })
})

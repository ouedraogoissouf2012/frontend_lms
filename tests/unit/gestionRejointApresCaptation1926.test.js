/**
 * lms_backend#1926 — la gestion ne modère qu'avec sa Captation, et le serveur la lit à l'entrée (`join`). Le premier
 * `join` part AVANT la fenêtre « Rejoindre le cours » : son jeton ne connaît pas le choix fait dans la fenêtre. Pour la
 * gestion, et pour elle seule, le choix est donc déposé (attendu), puis un NOUVEAU `join` rend le jeton qui reflète ce
 * choix, AVANT le montage de la salle. La salle montée porte ce jeton-là.
 *
 * Le VRAI `useJitsiRoom` est monté ; seul le chargeur du script externe rend le double de l'IFrame API.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createFakeJitsiApi } from '../helpers/fakeJitsiApi'

const jitsi = createFakeJitsiApi()
const h = vi.hoisted(() => ({
  role: 'coordinateur',
  lms: {
    getActiveVisioParticipation: vi.fn(),
    saveVisioConsent: vi.fn(),
    getVisioConsent: vi.fn(),
    joinVisio: vi.fn(),
    leaveVisio: vi.fn(),
    startVisioRecording: vi.fn(),
    stopVisioRecording: vi.fn(),
    getVisioRecording: vi.fn(),
  },
  notifier: vi.fn(),
}))

vi.mock('@/composables/useJitsiExternalApi', () => ({ loadJitsiExternalApi: () => Promise.resolve(jitsi.FakeApi) }))
vi.mock('@/services/cache', () => ({ cacheKey: (n) => `${n}_test` }))
vi.mock('@/services/lms', () => ({ default: h.lms }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ token: 'jeton-de-session', currentUser: { role: h.role } }) }))
vi.mock('@/services/visioFeedback', () => ({
  notifyVisioError: h.notifier,
  notifyVisioSuccess: vi.fn(),
  notifyVisioWarning: vi.fn(),
  confirmVisioAction: vi.fn().mockResolvedValue(true),
}))

import VisioRoom from '@/components/visio/VisioRoom.vue'
import { useVisioStore } from '@/stores/visio'
import { resetVisioConsentForTests } from '@/composables/useVisioConsent'

/** La salle du premier `join`, avant la fenêtre : la gestion n'avait pas encore accordé sa Captation. */
const PREMIERE_CLE = {
  domain: 'visio.test', roomName: 'lms_abc', jwt: 'jeton-avant-la-fenetre', displayName: 'Coord', canManageRecording: false, estModerateur: false,
}
const reponseJoin = (jeton, moderateur) => ({
  success: true,
  data: { visio_room_id: 'lms_abc', visio_token: jeton, visio_token_available: true, can_manage_recording: false, is_moderator: moderateur },
})

beforeEach(() => {
  vi.stubEnv('VITE_JITSI_DOMAIN', 'visio.test')
  setActivePinia(createPinia())
  resetVisioConsentForTests()
  for (const f of Object.values(h.lms)) f.mockReset()
  h.notifier.mockReset()
  h.role = 'coordinateur'
  h.lms.getActiveVisioParticipation.mockResolvedValue({ success: true, data: null })
  h.lms.saveVisioConsent.mockResolvedValue({ success: true })
  h.lms.getVisioConsent.mockResolvedValue({ success: true, data: null })
  h.lms.joinVisio.mockResolvedValue(reponseJoin('jeton-apres-la-fenetre', true))
  h.lms.leaveVisio.mockResolvedValue({ success: true })
})

/** La salle, la fenêtre ouverte sur la première clé ; rend le composant et la fenêtre. */
async function ouvrirLaFenetre() {
  const wrapper = mount(VisioRoom, { attachTo: document.body })
  const store = useVisioStore()
  store.activeSeanceId = 349
  store.isInVisio = true
  store.roomConfig = PREMIERE_CLE
  await wrapper.vm.$nextTick()
  return { wrapper, store, fenetre: wrapper.findComponent({ name: 'VisioJoinChoice' }) }
}

/** Coche la Captation dans la fenêtre, puis « Rejoindre le cours ». */
async function rejoindreAvecCaptation(fenetre) {
  await fenetre.findAll('.consent input[type="checkbox"]')[0].setValue(true)
  await fenetre.findAll('button').find((b) => b.text() === 'Rejoindre le cours').trigger('click')
  await flushPromises()
}

describe('la gestion entre avec le jeton de SON choix (lms_backend#1926)', () => {
  it.each(['coordinateur', 'admin'])('%s : le choix déposé, un nouveau join, et la salle montée porte ce jeton', async (role) => {
    h.role = role
    const { wrapper, fenetre } = await ouvrirLaFenetre()

    await rejoindreAvecCaptation(fenetre)

    expect(h.lms.saveVisioConsent).toHaveBeenLastCalledWith({ captation: true, diffusion: false, reutilisation: false })
    expect(h.lms.joinVisio).toHaveBeenCalledTimes(1)
    expect(h.lms.joinVisio).toHaveBeenCalledWith(349)
    expect(h.lms.saveVisioConsent.mock.invocationCallOrder.at(-1)).toBeLessThan(h.lms.joinVisio.mock.invocationCallOrder[0])
    expect(jitsi.last().options.jwt).toBe('jeton-apres-la-fenetre')
    wrapper.unmount()
  })

  it('le nouveau join attend le dépôt du choix : rien ne part avant sa réponse', async () => {
    let tenir
    h.lms.saveVisioConsent.mockImplementation(() => new Promise((r) => { tenir = r }))
    const { wrapper, fenetre } = await ouvrirLaFenetre()
    const avant = jitsi.instances.length

    await rejoindreAvecCaptation(fenetre)
    expect(h.lms.joinVisio).not.toHaveBeenCalled()
    expect(jitsi.instances.length).toBe(avant)

    tenir({ success: true })
    await flushPromises()
    expect(h.lms.joinVisio).toHaveBeenCalledTimes(1)
    expect(jitsi.last().options.jwt).toBe('jeton-apres-la-fenetre')
    wrapper.unmount()
  })

  it.each(['enseignant', 'etudiant'])('%s : aucun nouveau join, la salle garde la clé de l’entrée', async (role) => {
    h.role = role
    const { wrapper, fenetre } = await ouvrirLaFenetre()

    await rejoindreAvecCaptation(fenetre)

    expect(h.lms.joinVisio).not.toHaveBeenCalled()
    expect(jitsi.last().options.jwt).toBe('jeton-avant-la-fenetre')
    wrapper.unmount()
  })

  it('le nouveau join échoue : le motif est dit, la participation compensée, aucune salle montée', async () => {
    h.lms.joinVisio.mockRejectedValue(Object.assign(new Error('HTTP 500'), { userMessage: 'Connexion impossible.' }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper, store, fenetre } = await ouvrirLaFenetre()
    const avant = jitsi.instances.length

    await rejoindreAvecCaptation(fenetre)

    expect(h.notifier).toHaveBeenCalled()
    expect(store.roomConfig).toBeNull()
    expect(store.isInVisio).toBe(false)
    expect(jitsi.instances.length).toBe(avant)
    wrapper.unmount()
  })
})

describe('la fenêtre de la gestion montre le choix du SERVEUR (lms_backend#1926)', () => {
  it('une Captation déjà accordée est cochée, et rejoindre sans rien toucher la garde', async () => {
    h.lms.getVisioConsent.mockResolvedValue({ success: true, data: { captation: true, diffusion: false, reutilisation: false } })
    const { wrapper, fenetre } = await ouvrirLaFenetre()
    await flushPromises()

    expect(fenetre.findAll('.consent input[type="checkbox"]')[0].element.checked).toBe(true)
    await fenetre.findAll('button').find((b) => b.text() === 'Rejoindre le cours').trigger('click')
    await flushPromises()

    expect(h.lms.saveVisioConsent).toHaveBeenLastCalledWith({ captation: true, diffusion: false, reutilisation: false })
    expect(jitsi.last().options.jwt).toBe('jeton-apres-la-fenetre')
    wrapper.unmount()
  })

  it.each(['enseignant', 'etudiant'])('%s : la fenêtre garde son comportement, sans relecture', async (role) => {
    h.role = role
    const { wrapper } = await ouvrirLaFenetre()
    await flushPromises()

    expect(h.lms.getVisioConsent).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

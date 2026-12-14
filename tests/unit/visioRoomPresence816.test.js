/**
 * #816 — la salle RÉELLE porte le bandeau « présence non suivie » : il se lit dans la barre de la visio, sans la fermer.
 * Même montage que visioRoomJonction.test.js : seul le chargeur du script Jitsi est doublé.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

import { createFakeJitsiApi } from '../helpers/fakeJitsiApi'

const jitsi = createFakeJitsiApi()
const { lms } = vi.hoisted(() => ({
  lms: {
    getActiveVisioParticipation: vi.fn(), saveVisioConsent: vi.fn(), heartbeatVisio: vi.fn(), joinVisio: vi.fn(),
  },
}))

vi.mock('@/composables/useJitsiExternalApi', () => ({ loadJitsiExternalApi: () => Promise.resolve(jitsi.FakeApi) }))
vi.mock('@/services/cache', () => ({ cacheKey: (n) => `${n}_test` }))
vi.mock('@/services/lms', () => ({ default: lms }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ token: 'jeton-de-session', currentUser: { role: 'etudiant' } }) }))
vi.mock('@/services/visioFeedback', () => ({
  notifyVisioError: vi.fn(), notifyVisioSuccess: vi.fn(), notifyVisioWarning: vi.fn(), notifyVisioInfo: vi.fn(),
  confirmVisioAction: vi.fn().mockResolvedValue(true),
}))

import VisioRoom from '@/components/visio/VisioRoom.vue'
import { useVisioStore } from '@/stores/visio'

beforeEach(() => {
  setActivePinia(createPinia())
  lms.getActiveVisioParticipation.mockResolvedValue({ success: true, data: null })
  lms.saveVisioConsent.mockResolvedValue({ success: true })
  lms.heartbeatVisio.mockRejectedValue({ response: { status: 404, data: { success: false } } })
})

describe('VisioRoom — la présence non suivie se dit dans la salle (#816)', () => {
  it('un 404 sans motif garde la salle ouverte, et le bandeau s’y lit avec « Revenir dans le cours »', async () => {
    const wrapper = mount(VisioRoom, { attachTo: document.body })
    const store = useVisioStore()
    store.roomConfig = { domain: 'visio.test', roomName: 'lms_abc', jwt: 'jeton', displayName: 'Awa' }
    store.activeSeanceId = 42
    store.isInVisio = true
    await wrapper.vm.$nextTick()
    await wrapper.findComponent({ name: 'VisioJoinChoice' }).vm.$emit('rejoindre', 'complet')
    await store.sendHeartbeat()
    await flushPromises()
    expect(wrapper.find('.visio-room').exists()).toBe(true)
    expect(wrapper.get('.visio-room [role="status"]').text()).toContain('Votre présence n’est plus suivie.')
    expect(wrapper.get('.visio-room [role="status"] button').text()).toBe('Revenir dans le cours')
    wrapper.unmount()
  })
})

/**
 * #816 — à l'écran et dans le store : un 404 du heartbeat ne ferme plus la salle en silence.
 *
 * Le VRAI store et le VRAI moteur de heartbeat sont montés ; seuls le service HTTP, la sortie par beacon et les toasts
 * sont doublés. L'état de participation est posé tel que `joinVisio` le laisse (salle décrite, visio en cours).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

const { lms, notifyVisioInfo, notifyVisioWarning } = vi.hoisted(() => ({
  lms: { heartbeatVisio: vi.fn(), joinVisio: vi.fn(), leaveVisio: vi.fn() },
  notifyVisioInfo: vi.fn(),
  notifyVisioWarning: vi.fn(),
}))
vi.mock('@/services/lms', () => ({ default: lms }))
vi.mock('@/services/visioLeave', () => ({ sendVisioLeaveBeacon: vi.fn().mockResolvedValue(true) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ token: 'jeton', currentUser: { role: 'etudiant' } }) }))
vi.mock('@/services/visioFeedback', () => ({
  notifyVisioInfo, notifyVisioWarning, notifyVisioError: vi.fn(), notifyVisioSuccess: vi.fn(),
  confirmVisioAction: vi.fn().mockResolvedValue(true),
}))

import { useVisioStore } from '@/stores/visio'
import PresenceNonSuivie from '@/components/visio/PresenceNonSuivie.vue'
import { RETOUR_REUSSI } from '@/composables/useRetourDePresence'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

const SALLE = Object.freeze({ domain: 'visio.test', roomName: 'lms_abc', jwt: 'jeton', displayName: 'Awa' })

function enVisio() {
  const store = useVisioStore()
  store.roomConfig = SALLE
  store.activeSeanceId = 42
  store.isInVisio = true
  return store
}

const refus404 = (reason) => ({ response: { status: 404, data: { success: false, ...(reason && { reason }) } } })

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
  for (const f of Object.values(lms)) f.mockReset()
  lms.heartbeatVisio.mockResolvedValue({ success: true })
  lms.joinVisio.mockResolvedValue({ success: true })
  notifyVisioInfo.mockReset()
  notifyVisioWarning.mockReset()
})

afterEach(async () => {
  await useVisioStore().leaveVisio()
  vi.useRealTimers()
})

describe('store — le 404 du heartbeat selon son motif', () => {
  it('participation_closed : un seul retour (join), la salle reste montée telle quelle, et l’information est donnée', async () => {
    const store = enVisio()
    lms.heartbeatVisio.mockRejectedValueOnce(refus404('participation_closed'))
    await store.sendHeartbeat()
    await flushPromises()
    expect(lms.joinVisio).toHaveBeenCalledOnce()
    expect(lms.joinVisio).toHaveBeenCalledWith(42)
    expect(store.roomConfig).toStrictEqual(SALLE)
    expect(store.isInVisio).toBe(true)
    expect(notifyVisioInfo).toHaveBeenCalledWith(RETOUR_REUSSI)
  })

  it('visio_ended : la salle se ferme, avec le motif', async () => {
    const store = enVisio()
    lms.heartbeatVisio.mockRejectedValueOnce(refus404('visio_ended'))
    await store.sendHeartbeat()
    await flushPromises()
    expect(lms.joinVisio).not.toHaveBeenCalled()
    expect(store.roomConfig).toBeNull()
    expect(notifyVisioWarning).toHaveBeenCalledWith(ERROR_MESSAGES.visioEnded)
  })

  it('sans motif : la salle reste, la présence est dite non suivie', async () => {
    const store = enVisio()
    lms.heartbeatVisio.mockRejectedValueOnce(refus404(null))
    await store.sendHeartbeat()
    await flushPromises()
    expect(store.roomConfig).toStrictEqual(SALLE)
    expect(store.presenceNonSuivie).toBe(true)
    expect(lms.joinVisio).not.toHaveBeenCalled()
  })
})

describe('PresenceNonSuivie — le bandeau dans la salle', () => {
  it('rien tant que la présence est suivie', () => {
    enVisio()
    const wrapper = mount(PresenceNonSuivie)
    expect(wrapper.text()).toBe('')
  })

  it('le dit, et « Revenir dans le cours » rejoint : le bandeau disparaît', async () => {
    const store = enVisio()
    lms.heartbeatVisio.mockRejectedValueOnce(refus404(null))
    await store.sendHeartbeat()
    await flushPromises()
    const wrapper = mount(PresenceNonSuivie)
    expect(wrapper.get('[role="status"]').text()).toContain('Votre présence n’est plus suivie.')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(lms.joinVisio).toHaveBeenCalledWith(42)
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })
})

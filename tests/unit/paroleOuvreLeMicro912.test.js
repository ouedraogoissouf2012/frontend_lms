/**
 * #912 — dans la salle, « Donner la parole » ouvre le micro du BON participant. La salle est montée pour de vrai
 * (`VisioRoom`, le vrai `useJitsiRoom`) ; seul le chargeur du script externe rend le double de l'IFrame API
 * (tests/helpers/fakeJitsiApi.js), qui rend `getRoomsInfo()` sous la forme de l'API déployée et consigne chaque
 * `executeCommand`.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createFakeJitsiApi } from '../helpers/fakeJitsiApi'

const jitsi = createFakeJitsiApi()
const h = vi.hoisted(() => ({
  lms: {
    getActiveVisioParticipation: vi.fn(),
    saveVisioConsent: vi.fn(),
    startVisioRecording: vi.fn(),
    stopVisioRecording: vi.fn(),
    getVisioRecording: vi.fn(),
    getIntervenantsVisio: vi.fn(),
    donnerLaParole: vi.fn(),
  },
}))

vi.mock('@/composables/useJitsiExternalApi', () => ({ loadJitsiExternalApi: () => Promise.resolve(jitsi.FakeApi) }))
vi.mock('@/services/cache', () => ({ cacheKey: (n) => `${n}_test` }))
vi.mock('@/services/lms', () => ({ default: h.lms }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ token: 'jeton-de-session', currentUser: { role: 'enseignant' } }) }))
vi.mock('@/services/visioFeedback', () => ({
  notifyVisioError: vi.fn(),
  notifyVisioSuccess: vi.fn(),
  notifyVisioWarning: vi.fn(),
  confirmVisioAction: vi.fn().mockResolvedValue(true),
}))

import VisioRoom from '@/components/visio/VisioRoom.vue'
import { useVisioStore } from '@/stores/visio'

// L'enseignant propriétaire : modérateur, et il peut enregistrer (#903 : deux drapeaux).
const ROOM_CONFIG = {
  domain: 'visio.test', roomName: 'lms_abc', jwt: 'jeton', displayName: 'Awa', canManageRecording: true, estModerateur: true,
}
const STATUT = {
  success: true,
  data: {
    recording: { status: 'recording' },
    politique: { pendant_l_enregistrement: { couper_micros_apprenants: true } },
    apprenants_pouvant_parler: [7],
  },
}
const APPRENANTS = [{ user_id: 7, nom: 'Awa Koné', captation: true, diffusion: true, peut_parler: true, a_eu_la_parole: false }]
/** `getRoomsInfo()` tel que l'API le rend : le participant local d'abord, puis les autres. */
const SALLE = {
  rooms: [{
    isMainRoom: true,
    id: 'lms_abc@conference.meet.jitsi',
    participants: [
      { id: 'jitsi-local', role: 'moderator', displayName: 'Enseignant', userContext: { id: '3', name: 'Enseignant' } },
      { id: 'jitsi-awa', role: 'participant', displayName: 'Awa Koné', userContext: { id: '7', name: 'Awa Koné' } },
    ],
  }],
}

beforeEach(() => {
  setActivePinia(createPinia())
  for (const f of Object.values(h.lms)) f.mockReset()
  h.lms.getActiveVisioParticipation.mockResolvedValue({ success: true, data: null })
  h.lms.startVisioRecording.mockResolvedValue({ success: true })
  h.lms.getVisioRecording.mockResolvedValue(STATUT)
  h.lms.getIntervenantsVisio.mockResolvedValue({ success: true, data: { apprenants: APPRENANTS } })
  h.lms.donnerLaParole.mockResolvedValue({ success: true })
})

async function donnerLaParoleDansLaSalle(salle) {
  const wrapper = mount(VisioRoom, { attachTo: document.body })
  const store = useVisioStore()
  store.activeSeanceId = 349
  store.roomConfig = ROOM_CONFIG
  await wrapper.vm.$nextTick()
  await wrapper.findComponent({ name: 'VisioJoinChoice' }).vm.$emit('rejoindre', 'complet')
  await flushPromises()
  jitsi.last().roomsInfo = salle
  jitsi.last().emit('videoConferenceJoined', { roomName: 'lms_abc' })
  jitsi.last().emit('recordingStatusChanged', { on: true, mode: 'file' })
  await flushPromises()
  await wrapper.get('.moderation-en-salle__apprenant button').trigger('click')
  await flushPromises()
  return wrapper
}

const demandesDeMicro = () => jitsi.last().commands.filter((c) => c.name === 'askToUnmute')

describe('VisioRoom — « Donner la parole » ouvre le micro de l’apprenant (#912)', () => {
  it('la parole consignée, la salle demande au participant de l’apprenant d’ouvrir son micro', async () => {
    const wrapper = await donnerLaParoleDansLaSalle(SALLE)

    expect(h.lms.donnerLaParole).toHaveBeenCalledWith(349, 7)
    expect(demandesDeMicro()).toEqual([{ name: 'askToUnmute', args: ['jitsi-awa'] }])
    expect(wrapper.get('.moderation-en-salle__apprenant').text())
      .toContain("Parole donnée. La salle lui demande d'ouvrir son micro.")
    wrapper.unmount()
  })

  it('l’apprenant absent de la salle : aucun ordre, la phrase de repli', async () => {
    const sansAwa = { rooms: [{ ...SALLE.rooms[0], participants: [SALLE.rooms[0].participants[0]] }] }
    const wrapper = await donnerLaParoleDansLaSalle(sansAwa)

    expect(demandesDeMicro()).toEqual([])
    expect(wrapper.get('.moderation-en-salle__apprenant').text())
      .toContain('Parole donnée. Activez son micro dans la liste des participants de la salle.')
    wrapper.unmount()
  })
})

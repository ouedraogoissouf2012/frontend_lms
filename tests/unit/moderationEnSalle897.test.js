/**
 * #897 — dans la salle, à l'écran du MODÉRATEUR et de lui seul : les consignes de captation appliquées par l'IFrame
 * API quand l'enregistrement démarre, défaites quand il s'arrête, et le panneau « Donner la parole ».
 *
 * Le VRAI `useJitsiRoom` est monté ; seul le chargeur du script externe rend le double partagé de l'IFrame API
 * (tests/helpers/fakeJitsiApi.js), qui consigne chaque `executeCommand`.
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

// #903 : l'enseignant propriétaire modère (`estModerateur`) ET peut enregistrer (`canManageRecording`), deux drapeaux.
const ROOM_CONFIG = {
  domain: 'visio.test', roomName: 'lms_abc', jwt: 'jeton', displayName: 'Awa', canManageRecording: true, estModerateur: true,
}
const STATUT = {
  success: true,
  data: {
    recording: { status: 'recording' },
    politique: {
      capture_teacher_view: true,
      capture_screen_share: true,
      capture_learner_tiles: false,
      capture_learner_audio: false,
      pendant_l_enregistrement: {
        couper_micros_apprenants: true,
        couper_cameras_apprenants: true,
        enregistreur_suit_l_enseignant: true,
      },
    },
    apprenants_pouvant_parler: [7],
  },
}
const APPRENANTS = [
  { user_id: 7, nom: 'Awa Koné', captation: true, diffusion: true, peut_parler: true, a_eu_la_parole: false },
  { user_id: 8, nom: 'Ben Traoré', captation: true, diffusion: false, peut_parler: false, a_eu_la_parole: false },
]

beforeEach(() => {
  setActivePinia(createPinia())
  for (const f of Object.values(h.lms)) f.mockReset()
  h.lms.getActiveVisioParticipation.mockResolvedValue({ success: true, data: null })
  h.lms.startVisioRecording.mockResolvedValue({ success: true })
  h.lms.stopVisioRecording.mockResolvedValue({ success: true })
  h.lms.getVisioRecording.mockResolvedValue(STATUT)
  h.lms.getIntervenantsVisio.mockResolvedValue({ success: true, data: { apprenants: APPRENANTS } })
  h.lms.donnerLaParole.mockResolvedValue({ success: true })
})

async function ouvrirSalle(config = ROOM_CONFIG) {
  const wrapper = mount(VisioRoom, { attachTo: document.body })
  const store = useVisioStore()
  store.activeSeanceId = 349
  store.roomConfig = config
  await wrapper.vm.$nextTick()
  await wrapper.findComponent({ name: 'VisioJoinChoice' }).vm.$emit('rejoindre', 'complet')
  await flushPromises()
  jitsi.last().emit('videoConferenceJoined', { roomName: 'lms_abc' })
  await flushPromises()
  return wrapper
}

const commandesDeModeration = () => jitsi.last().commands.filter((c) => ['toggleModeration', 'setFollowMe'].includes(c.name))

describe('VisioRoom — le modérateur applique la politique servie (#897)', () => {
  it('l’enregistrement démarre : micros et caméras coupés, l’enregistreur suit l’enseignant', async () => {
    const wrapper = await ouvrirSalle()

    jitsi.last().emit('recordingStatusChanged', { on: true, mode: 'file' })
    await flushPromises()

    expect(h.lms.getVisioRecording).toHaveBeenCalledWith(349)
    expect(commandesDeModeration()).toEqual([
      { name: 'toggleModeration', args: [true, 'audio'] },
      { name: 'toggleModeration', args: [true, 'video'] },
      { name: 'setFollowMe', args: [true, true] },
    ])
    const panneau = wrapper.get('.moderation-en-salle')
    expect(panneau.text()).toContain("Micros et caméras des apprenants coupés pendant l'enregistrement.")
    expect(panneau.text()).toContain("L'enregistrement suit votre vue et votre partage d'écran.")
    wrapper.unmount()
  })

  it('l’enregistrement s’arrête : tout est défait, le panneau disparaît', async () => {
    const wrapper = await ouvrirSalle()
    jitsi.last().emit('recordingStatusChanged', { on: true, mode: 'file' })
    await flushPromises()

    jitsi.last().emit('recordingStatusChanged', { on: false, mode: 'file' })
    await flushPromises()

    expect(commandesDeModeration().slice(3)).toEqual([
      { name: 'toggleModeration', args: [false, 'audio'] },
      { name: 'toggleModeration', args: [false, 'video'] },
      { name: 'setFollowMe', args: [false, true] },
    ])
    expect(wrapper.find('.moderation-en-salle').exists()).toBe(false)
    wrapper.unmount()
  })

  it('un participant qui n’est pas modérateur : aucune lecture, aucun ordre, aucun panneau', async () => {
    const wrapper = await ouvrirSalle({ ...ROOM_CONFIG, canManageRecording: false, estModerateur: false })

    jitsi.last().emit('recordingStatusChanged', { on: true, mode: 'file' })
    await flushPromises()

    expect(h.lms.getVisioRecording).not.toHaveBeenCalled()
    expect(commandesDeModeration()).toEqual([])
    expect(wrapper.find('.moderation-en-salle').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('VisioRoom — « Donner la parole » (#897)', () => {
  it('le bouton n’existe qu’à côté de l’apprenant qui peut parler', async () => {
    const wrapper = await ouvrirSalle()
    jitsi.last().emit('recordingStatusChanged', { on: true, mode: 'file' })
    await flushPromises()

    const lignes = wrapper.findAll('.moderation-en-salle__apprenant')
    expect(lignes).toHaveLength(2)
    const awa = lignes.find((l) => l.text().includes('Awa Koné'))
    const ben = lignes.find((l) => l.text().includes('Ben Traoré'))
    expect(awa.find('button').text()).toBe('Donner la parole')
    expect(ben.find('button').exists()).toBe(false)
    expect(ben.text()).toContain("N'a pas accordé la Captation et la Diffusion.")
    wrapper.unmount()
  })

  it('le geste consigne la parole et guide vers le micro de la salle', async () => {
    const wrapper = await ouvrirSalle()
    jitsi.last().emit('recordingStatusChanged', { on: true, mode: 'file' })
    await flushPromises()

    await wrapper.get('.moderation-en-salle__apprenant button').trigger('click')
    await flushPromises()

    expect(h.lms.donnerLaParole).toHaveBeenCalledWith(349, 7)
    expect(wrapper.get('.moderation-en-salle').text())
      .toContain('Parole donnée. Activez son micro dans la liste des participants de la salle.')
    wrapper.unmount()
  })

  it('un refus 422 est lu à côté du bouton', async () => {
    h.lms.donnerLaParole.mockRejectedValue(Object.assign(new Error('HTTP 422'), {
      response: { status: 422, data: { success: false, reason: 'diffusion_absente' } },
    }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await ouvrirSalle()
    jitsi.last().emit('recordingStatusChanged', { on: true, mode: 'file' })
    await flushPromises()

    await wrapper.get('.moderation-en-salle__apprenant button').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text())
      .toBe("Cet apprenant n'a pas accordé la Diffusion : il ne peut pas recevoir la parole.")
    wrapper.unmount()
  })
})

/**
 * #903 — le statut de modérateur vient de `estModerateur` (`is_moderator` du serveur, le claim du jeton), plus du droit
 * d'enregistrer. La gestion de l'école modère sans enregistrer : elle applique les consignes et voit « Donner la
 * parole », sans le bouton « Enregistrer le cours ». Les ordres Jitsi sont idempotents : deux modérateurs qui les
 * appliquent posent le même état.
 */
describe('VisioRoom — le statut de modérateur est explicite (#903)', () => {
  it('la gestion modère sans enregistrer : consignes, panneau, et aucun bouton d’enregistrement', async () => {
    const wrapper = await ouvrirSalle({ ...ROOM_CONFIG, canManageRecording: false, estModerateur: true })

    jitsi.last().emit('recordingStatusChanged', { on: true, mode: 'file' })
    await flushPromises()

    expect(h.lms.getVisioRecording).toHaveBeenCalledWith(349)
    expect(commandesDeModeration()).toEqual([
      { name: 'toggleModeration', args: [true, 'audio'] },
      { name: 'toggleModeration', args: [true, 'video'] },
      { name: 'setFollowMe', args: [true, true] },
    ])
    const awa = wrapper.findAll('.moderation-en-salle__apprenant').find((l) => l.text().includes('Awa Koné'))
    expect(awa.find('button').text()).toBe('Donner la parole')
    expect(wrapper.find('.visio-room__record').exists()).toBe(false)
    wrapper.unmount()
  })

  it('le droit d’enregistrer seul ne fait pas modérateur : aucune lecture, aucun ordre, aucun panneau', async () => {
    const wrapper = await ouvrirSalle({ ...ROOM_CONFIG, canManageRecording: true, estModerateur: false })

    jitsi.last().emit('recordingStatusChanged', { on: true, mode: 'file' })
    await flushPromises()

    expect(h.lms.getVisioRecording).not.toHaveBeenCalled()
    expect(commandesDeModeration()).toEqual([])
    expect(wrapper.find('.moderation-en-salle').exists()).toBe(false)
    wrapper.unmount()
  })
})

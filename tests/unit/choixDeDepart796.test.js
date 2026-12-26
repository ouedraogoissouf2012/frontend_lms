/**
 * #796 (remarque n° 12 du test du 12/12) — « Quitter le cours » propose de terminer la séance.
 *
 * Avant : le bouton « Quitter le cours » de la salle sortait sans rien demander ; la séance restait EN DIRECT, et il
 * fallait penser au « Terminer » de la carte. La question de #582 n'existait que sur l'AUTRE chemin (raccrocher dans
 * Jitsi), posée après la sortie, pour l'enseignant seul. Attendu (ARRÊT 1 validé) : UNE fenêtre de départ sur les deux
 * chemins, avant la sortie pour le bouton, pour le rôle qui peut terminer (enseignant, coordinateur) :
 * « Terminer la séance pour tous » (principal), « Quitter seulement » (le texte dit ce qui suit), « Rester dans le
 * cours ». Après la fin : « Faire l'appel » si le serveur sert l'appel à ce lecteur (GET /appel 200), sinon rien.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const h = vi.hoisted(() => ({
  endVisio: vi.fn(), getActive: vi.fn(), getAppel: vi.fn(), leaveVisio: vi.fn(), confirm: vi.fn(),
  auth: { token: 'jeton', currentUser: { role: 'enseignant' }, user: { role: 'enseignant' } },
  store: null,
}))
vi.mock('@/composables/useJitsiRoom', () => ({
  useJitsiRoom: () => ({
    isRecording: { value: false }, isJoined: { value: true }, mount: vi.fn(), dispose: vi.fn(), on: vi.fn(),
    startRecording: vi.fn(), stopRecording: vi.fn(),
  }),
}))
vi.mock('@/composables/useVisioRecordingMirror', () => ({
  useVisioRecordingMirror: () => ({ mirroredOn: { value: null }, onProviderStatus: vi.fn(), reset: vi.fn() }),
}))
vi.mock('@/services/lms', () => ({ default: { getActiveVisioParticipation: (...a) => h.getActive(...a), endVisio: (...a) => h.endVisio(...a) } }))
vi.mock('@/services/lmsSeances', () => ({ lmsSeancesService: { getAppel: (...a) => h.getAppel(...a) } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/stores/visio', () => ({ useVisioStore: () => h.store }))
vi.mock('@/services/visioFeedback', () => ({
  confirmVisioAction: (...a) => h.confirm(...a), notifyVisioSuccess: vi.fn(), notifyVisioError: vi.fn(), notifyVisioWarning: vi.fn(),
}))

import VisioRoom from '@/components/visio/VisioRoom.vue'

const jouerLeRole = (role) => {
  h.auth.currentUser = { role }
  h.auth.user = { role }
}
const dans = (sel) => document.body.querySelector(sel)
const cliquer = async (sel) => { dans(sel).click(); await flushPromises() }
const fenetre = () => dans('[data-test="choix-depart"]')

/** La salle ouverte (mode choisi) sur la séance 5. */
async function entrerDansLaSalle() {
  const w = mount(VisioRoom, { attachTo: document.body })
  await flushPromises()
  await w.findComponent({ name: 'VisioJoinChoice' }).vm.$emit('rejoindre', 'complet')
  await flushPromises()
  return w
}

beforeEach(() => {
  for (const k of ['endVisio', 'getActive', 'getAppel', 'leaveVisio', 'confirm']) h[k].mockReset()
  h.getActive.mockResolvedValue({ data: null })
  h.endVisio.mockResolvedValue({ success: true, data: { participants_count: 3 } })
  h.getAppel.mockResolvedValue({ seance_id: 5, eleves: [] })
  h.store = reactive({
    roomConfig: { domain: 'visio.example.test', roomName: 'lms_abc', jwt: 'j', canManageRecording: false },
    activeSeanceId: 5,
    isInVisio: true,
    registerRoomCommands: vi.fn(),
    handleRoomLeft: vi.fn(),
    joinVisio: vi.fn(),
    // lms_backend#1926 : la gestion refait un join avant le montage ; ici, la clé reste celle de l'entrée.
    rafraichirLaCle: vi.fn().mockResolvedValue(undefined),
    leaveVisio: (...a) => h.leaveVisio(...a),
  })
  h.leaveVisio.mockImplementation(async () => { h.store.roomConfig = null; h.store.activeSeanceId = null })
  jouerLeRole('enseignant')
})

afterEach(() => { document.body.innerHTML = '' })

describe('#796 — « Quitter le cours » (le bouton de la salle)', () => {
  it('enseignant : la fenêtre s’ouvre AVANT toute sortie', async () => {
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    expect(fenetre()).not.toBeNull()
    expect(h.leaveVisio).not.toHaveBeenCalled()
    expect(h.endVisio).not.toHaveBeenCalled()
    w.unmount()
  })

  it('« Terminer la séance pour tous » est l’action principale ; « Quitter seulement » et « Rester » sont offerts', async () => {
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    expect(dans('[data-test="depart-terminer"]').textContent).toContain('Terminer la séance pour tous')
    expect(dans('[data-test="depart-terminer"]').classList).toContain('btn-primary')
    expect(dans('[data-test="depart-quitter"]').textContent).toContain('Quitter seulement')
    expect(dans('[data-test="depart-rester"]').textContent).toContain('Rester dans le cours')
    w.unmount()
  })

  it('enseignant : le texte dit ce qui suit un départ seul (la règle du serveur, lms_backend#1906)', async () => {
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    expect(dans('[data-test="depart-explication"]').textContent.trim()).toBe(
      'Si vous quittez seulement, la séance continue sans vous. Si vous ne revenez pas, elle se terminera automatiquement 5 à 10 minutes après votre départ.',
    )
    w.unmount()
  })

  it('coordinateur : la fenêtre aussi, avec le texte qui le concerne (la règle « enseignant » l’ignore)', async () => {
    jouerLeRole('coordinateur')
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    expect(fenetre()).not.toBeNull()
    expect(dans('[data-test="depart-explication"]').textContent.trim()).toBe(
      'Si vous quittez seulement, la séance continue. Elle se terminera automatiquement 10 à 15 minutes après le départ du dernier participant.',
    )
    w.unmount()
  })

  it('« Terminer la séance pour tous » : end-visio, puis la sortie ; la fenêtre dit que c’est fait', async () => {
    const ordre = []
    h.endVisio.mockImplementation(async () => { ordre.push('fin'); return { success: true } })
    h.leaveVisio.mockImplementation(async () => { ordre.push('sortie'); h.store.roomConfig = null })
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    await cliquer('[data-test="depart-terminer"]')
    expect(h.endVisio).toHaveBeenCalledWith(5)
    expect(ordre).toEqual(['fin', 'sortie'])
    expect(dans('[data-test="depart-termine"]').textContent).toContain('Visio terminée pour tous les participants.')
    w.unmount()
  })

  it('« Terminer pour tous » refusé : le motif dans la fenêtre (R2), ni sortie ni silence', async () => {
    h.endVisio.mockResolvedValue({ success: false, reason: 'seance_past' })
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    await cliquer('[data-test="depart-terminer"]')
    const erreur = dans('[data-test="depart-erreur"]')
    expect(erreur.getAttribute('role')).toBe('alert')
    expect(erreur.textContent).toBe('Cette séance est passée : elle est verrouillée (ni modification, ni visio).')
    expect(h.leaveVisio).not.toHaveBeenCalled()
    expect(fenetre()).not.toBeNull()
    w.unmount()
  })

  it('double clic sur « Terminer pour tous » : un seul end-visio', async () => {
    let liberer
    h.endVisio.mockImplementation(() => new Promise((r) => { liberer = () => r({ success: true }) }))
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    dans('[data-test="depart-terminer"]').click()
    dans('[data-test="depart-terminer"]').click()
    liberer()
    await flushPromises()
    expect(h.endVisio).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('« Quitter seulement » : la sortie, sans fin de la séance ; la fenêtre se ferme', async () => {
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    await cliquer('[data-test="depart-quitter"]')
    expect(h.leaveVisio).toHaveBeenCalledTimes(1)
    expect(h.endVisio).not.toHaveBeenCalled()
    expect(fenetre()).toBeNull()
    w.unmount()
  })

  it('« Rester dans le cours » : ni sortie, ni fin ; la salle reste', async () => {
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    await cliquer('[data-test="depart-rester"]')
    expect(h.leaveVisio).not.toHaveBeenCalled()
    expect(h.endVisio).not.toHaveBeenCalled()
    expect(fenetre()).toBeNull()
    expect(w.find('.visio-room').exists()).toBe(true)
    w.unmount()
  })

  it.each(['etudiant', 'admin'])('%s : la sortie directe, sans fenêtre (il ne peut pas terminer la séance)', async (role) => {
    jouerLeRole(role)
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    expect(fenetre()).toBeNull()
    expect(h.leaveVisio).toHaveBeenCalledTimes(1)
    w.unmount()
  })
})

describe('#796 — après la fin, l’étape suivante', () => {
  async function terminer() {
    const w = await entrerDansLaSalle()
    await w.find('.visio-room__leave').trigger('click')
    await flushPromises()
    await cliquer('[data-test="depart-terminer"]')
    return w
  }

  it('l’appel servi à ce lecteur (200) : « Faire l’appel » est proposé', async () => {
    const w = await terminer()
    expect(h.getAppel).toHaveBeenCalledWith(5)
    expect(fenetre().textContent).toContain('Faire l’appel')
    w.unmount()
  })

  it('l’appel refusé (403, école KLASSCI…) : aucun « Faire l’appel », seulement « Fermer »', async () => {
    h.getAppel.mockRejectedValue(Object.assign(new Error('Forbidden'), { response: { status: 403 } }))
    const w = await terminer()
    expect(fenetre().textContent).not.toContain('Faire l’appel')
    await cliquer('[data-test="depart-fermer"]')
    expect(fenetre()).toBeNull()
    w.unmount()
  })
})

describe('#796 — raccrocher dans Jitsi : la même fenêtre (remplace la question de #582)', () => {
  const depart = (seanceId) => window.dispatchEvent(new CustomEvent('visio:teacher-left', { detail: { seanceId } }))

  it('la fenêtre de départ s’ouvre, sans « Rester » (l’enseignant est déjà sorti), et plus de confirmation brute', async () => {
    const w = mount(VisioRoom, { attachTo: document.body })
    await flushPromises()
    depart(5)
    await flushPromises()
    expect(fenetre()).not.toBeNull()
    expect(dans('[data-test="depart-rester"]')).toBeNull()
    expect(h.confirm).not.toHaveBeenCalled()
    await cliquer('[data-test="depart-terminer"]')
    expect(h.endVisio).toHaveBeenCalledWith(5)
    w.unmount()
  })

  it('« Quitter seulement » après un raccrochage : rien de plus (la sortie est faite), la fenêtre se ferme', async () => {
    const w = mount(VisioRoom, { attachTo: document.body })
    await flushPromises()
    depart(5)
    await flushPromises()
    await cliquer('[data-test="depart-quitter"]')
    expect(h.endVisio).not.toHaveBeenCalled()
    expect(fenetre()).toBeNull()
    w.unmount()
  })
})

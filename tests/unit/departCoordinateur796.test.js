/**
 * #796 — la fenêtre de départ s'ouvre aussi quand on RACCROCHE dans Jitsi (`visio:teacher-left`, stores/visio.js).
 * Avant, l'événement ne partait que pour l'enseignant (`isTeacher`) ; le coordinateur, qui peut lui aussi terminer la
 * séance (`visio.animer`), sortait sans question. L'élève et l'admin, qui ne le peuvent pas, ne la voient pas.
 */
import { setActivePinia, createPinia } from 'pinia'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const h = vi.hoisted(() => ({ role: 'enseignant' }))
vi.mock('@/services/lms', () => ({ default: { leaveVisio: vi.fn(async () => ({ success: true })) } }))
vi.mock('@/services/visioLeave', () => ({ sendVisioLeaveBeacon: vi.fn(async () => true) }))
vi.mock('@/composables/useVisioHeartbeat', () => ({ useVisioHeartbeat: () => ({ start: vi.fn(), stop: vi.fn(), sendHeartbeat: vi.fn() }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ currentUser: { role: h.role, name: 'X' }, user: { role: h.role } }) }))

import { useVisioStore } from '@/stores/visio'

let recu
const ecouter = (e) => { recu.push(e.detail) }

beforeEach(() => {
  setActivePinia(createPinia())
  recu = []
  window.addEventListener('visio:teacher-left', ecouter)
})
afterEach(() => window.removeEventListener('visio:teacher-left', ecouter))

describe('#796 — raccrocher dans Jitsi ouvre la fenêtre de départ pour qui peut terminer', () => {
  it.each([['enseignant', 1], ['coordinateur', 1], ['etudiant', 0], ['admin', 0]])('%s : %i événement', async (role, attendus) => {
    h.role = role
    const store = useVisioStore()
    // La salle est ouverte sur la séance 5 (l'entrée elle-même est testée ailleurs).
    store.$patch({ isInVisio: true, activeSeanceId: 5 })
    store.handleRoomLeft()
    expect(recu).toHaveLength(attendus)
    if (attendus) expect(recu[0]).toEqual({ seanceId: 5 })
  })
})

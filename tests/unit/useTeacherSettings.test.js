/**
 * Test du composable useTeacherSettings (#H11 ≤300) : préférences persistées
 * (localStorage), indisponibilité du changement de mot de passe, déconnexion.
 * Services auth + toast + router mockés.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { authMock, toastMock, pushMock } = vi.hoisted(() => ({
  authMock: { getUser: vi.fn(), logout: vi.fn() },
  toastMock: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  pushMock: vi.fn(),
}))

vi.mock('@/services/api', () => ({ auth: authMock }))
vi.mock('@/composables/useToast', () => ({ toast: toastMock }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: pushMock }) }))

import { useTeacherSettings } from '@/composables/useTeacherSettings'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { useConfirm } from '@/composables/useConfirm'

async function setup() {
  let api
  const Comp = defineComponent({ setup() { api = useTeacherSettings(); return () => null } })
  mount(Comp)
  await flushPromises()
  return api
}

describe('useTeacherSettings (#H11)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    authMock.getUser.mockReturnValue({ nom: 'Prof', role: 'enseignant' })
  })

  it('charge les préférences depuis localStorage au montage', async () => {
    localStorage.setItem(STORAGE_KEYS.TEACHER_PREFERENCES, JSON.stringify({ emailNotifications: false, seanceReminders: true }))
    const s = await setup()
    expect(s.emailNotifications.value).toBe(false)
    // front#914 : les rappels de séance ne sont plus lus dans le navigateur (useRappelsDeSeance, sur le serveur).
    expect(s).not.toHaveProperty('seanceReminders')
  })

  it('persiste les préférences et notifie au save', async () => {
    const s = await setup()
    s.emailNotifications.value = false
    s.savePreferences()
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEACHER_PREFERENCES))
    expect(saved).toEqual({ emailNotifications: false })
    expect(toastMock.success).toHaveBeenCalled()
  })

  it('déconnecte après confirmation', async () => {
    const s = await setup()
    const p = s.logout() // ouvre la boîte de confirmation (asynchrone)
    useConfirm().accept() // l'utilisateur confirme
    await p
    expect(authMock.logout).toHaveBeenCalled()
    expect(pushMock).toHaveBeenCalledWith('/login')
  })

  it('ne déconnecte pas si l\'utilisateur annule', async () => {
    const s = await setup()
    const p = s.logout()
    useConfirm().cancel() // l'utilisateur annule
    await p
    expect(authMock.logout).not.toHaveBeenCalled()
  })
})

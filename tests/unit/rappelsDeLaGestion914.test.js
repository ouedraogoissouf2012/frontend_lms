/**
 * front#914 : le coordinateur, qui anime des séances, règle ses rappels dans les Paramètres de la gestion
 * (AdminSettings). Le compte n'y est lu qu'au montage du PARENT (useAdminSettings, onMounted), APRÈS celui de la
 * section : la lecture du serveur doit partir quand le rôle devient connu, sinon l'interrupteur reste désactivé.
 * L'admin (aucune séance à animer) n'a pas l'interrupteur et ne lit rien.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const h = vi.hoisted(() => ({ user: null, get: vi.fn(), put: vi.fn() }))
vi.mock('@/services/api', () => ({
  default: { get: (...a) => h.get(...a), put: (...a) => h.put(...a) },
  auth: { getUser: () => h.user, logout: vi.fn() },
}))
vi.mock('@/services/lms', () => ({ default: {} }))
vi.mock('@/services/cache', () => ({ cacheKey: (n) => `${n}_test` }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/composables/useToast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import AdminSettings from '@/views/admin/AdminSettings.vue'

const CHEMIN = '/lms/notifications/mes-preferences'
const STUBS = {
  DashboardLayout: { template: '<div><slot /></div>' },
  SettingsPersonalInfo: true,
  MonProfilForm: true,
  SettingsDisplaySection: true,
  SettingsSecurityCard: true,
  SettingsPermissions: true,
  SettingsSession: true,
  // lms_backend#1936 (R4) : la carte des rappels de l'école a son propre test (rappelsDeLEcole1936.test.js).
  SettingsRappelsDeLEcole: true,
  MonMotDePasseModal: true,
  VisioConsentSettings: true,
  BellIcon: true,
  BaseButton: { template: '<button><slot /></button>' },
}

async function monter(role) {
  h.user = { role, nom: 'Compte', email: 'compte@e2e.test' }
  const w = mount(AdminSettings, { global: { stubs: STUBS } })
  await flushPromises()
  return w
}

describe('Les rappels de séance dans les Paramètres de la gestion (front#914)', () => {
  beforeEach(() => {
    localStorage.clear()
    h.get.mockReset().mockResolvedValue({ success: true, data: { rappels_de_seance: false } })
    h.put.mockReset().mockResolvedValue({ success: true, data: { rappels_de_seance: true } })
  })

  it('coordinateur : la section lit le serveur une fois le rôle connu, puis l’interrupteur se règle par PUT', async () => {
    const w = await monter('coordinateur')

    expect(h.get).toHaveBeenCalledTimes(1)
    expect(h.get).toHaveBeenCalledWith(CHEMIN)
    const interrupteur = w.find('#rappels-de-seance')
    expect(interrupteur.element.disabled).toBe(false)
    expect(interrupteur.element.checked).toBe(false)

    await interrupteur.setValue(true)
    await flushPromises()
    expect(h.put).toHaveBeenCalledWith(CHEMIN, { rappels_de_seance: true })
    expect(localStorage.getItem('adminPreferences')).toBeNull()
  })

  it.each(['admin', 'superAdmin'])('%s : pas d’interrupteur, aucune lecture', async (role) => {
    const w = await monter(role)

    expect(w.find('#rappels-de-seance').exists()).toBe(false)
    expect(h.get).not.toHaveBeenCalled()
  })
})

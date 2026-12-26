/**
 * #899 — le coordinateur et l'admin retirent leur consentement visio dans leurs Paramètres, comme l'apprenant et
 * l'enseignant (lms_backend#1918, point 4) ; la fenêtre « Rejoindre le cours » (#859) les y renvoie donc.
 *
 * 1. Les Paramètres de la gestion montent l'écran « Consentement visio » : il lit le SERVEUR, et « Retirer » dépose.
 * 2. Le supradmin, qui ouvre aussi ces Paramètres mais n'a aucun établissement, ne l'a pas : son dépôt serait refusé
 *    en 422 (`VisioConsentService::record`), et il n'entre dans aucune visio. Sans rôle lu, rien n'est monté.
 * 3. La portée dite dans la fenêtre suit la MÊME règle : « dans Paramètres » pour chaque rôle qui a l'écran.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const h = vi.hoisted(() => ({ user: { role: 'admin' } }))
vi.mock('@/services/api', () => ({ auth: { getUser: () => h.user, logout: vi.fn() } }))
vi.mock('@/services/cache', () => ({ cacheKey: (n) => `${n}_test` }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/services/lms', () => ({
  default: {
    getVisioConsent: vi.fn().mockResolvedValue({ success: true, data: { captation: true, diffusion: true, reutilisation: false } }),
    saveVisioConsent: vi.fn().mockResolvedValue({ success: true }),
  },
}))

import AdminSettings from '@/views/admin/AdminSettings.vue'
import VisioConsentSettings from '@/components/visio/VisioConsentSettings.vue'
import { resetVisioConsentForTests } from '@/composables/useVisioConsent'
import lms from '@/services/lms'
import { blocDeConsentement } from '@/utils/consentementVisio'

const RETRAIT_PARAMETRES = "Votre choix vaut pour toutes vos séances, jusqu'à ce que vous le retiriez dans Paramètres."
const RETRAIT_ICI = "Votre choix vaut pour toutes vos séances, jusqu'à ce que vous le modifiiez ici."

const STUBS = {
  DashboardLayout: { template: '<div><slot /></div>' },
  SettingsPersonalInfo: true,
  MonProfilForm: true,
  SettingsDisplaySection: true,
  SettingsNotifications: true,
  SettingsSecurityCard: true,
  SettingsPermissions: true,
  SettingsSession: true,
  // lms_backend#1936 (R4) : la carte des rappels de l'école a son propre test (rappelsDeLEcole1936.test.js).
  SettingsRappelsDeLEcole: true,
  MonMotDePasseModal: true,
  BaseButton: { template: '<button><slot /></button>' },
}
const propre = (t) => String(t).replace(/\s+/g, ' ').trim()

async function monter(role) {
  h.user = role === null ? null : { role, nom: 'Compte', email: 'compte@e2e.test' }
  const w = mount(AdminSettings, { global: { stubs: STUBS } })
  await flushPromises()
  return w
}
const lignes = (w) => w.findAll('.consent-settings__ligne > span').map((s) => propre(s.text()))

beforeEach(() => {
  localStorage.clear()
  resetVisioConsentForTests()
  vi.clearAllMocks()
})

describe('#899 — les Paramètres de la gestion montent l’écran « Consentement visio »', () => {
  it.each(['coordinateur', 'admin', 'superAdmin'])('%s : la section est là, et dit ce que sait le serveur', async (role) => {
    const w = await monter(role)
    expect(w.findComponent(VisioConsentSettings).exists()).toBe(true)
    expect(w.findAll('h2').map((t) => t.text())).toContain('Consentement visio')
    expect(lms.getVisioConsent).toHaveBeenCalledTimes(1)
    expect(lignes(w)).toEqual(['Captation — accepté', 'Diffusion au groupe — accepté', 'Réutilisation — refusé'])
  })

  it('« Retirer » sur Captation dépose le choix complet, Captation retirée', async () => {
    const w = await monter('coordinateur')
    const ligne = w.findAll('.consent-settings__ligne').find((l) => l.text().includes('Captation'))
    await ligne.find('button').trigger('click')
    await flushPromises()
    expect(lms.saveVisioConsent).toHaveBeenLastCalledWith({ captation: false, diffusion: true, reutilisation: false })
    expect(lignes(w)[0]).toBe('Captation — refusé')
  })

  it('« Tout retirer » dépose les trois finalités retirées', async () => {
    const w = await monter('admin')
    const tout = w.findAll('button').find((b) => b.text() === 'Tout retirer')
    await tout.trigger('click')
    await flushPromises()
    expect(lms.saveVisioConsent).toHaveBeenLastCalledWith({ captation: false, diffusion: false, reutilisation: false })
  })
})

describe('#899 — le supradmin, sans établissement, n’a pas la section', () => {
  it.each(['supradmin', 'inconnu', null])('%s : aucune section, aucune lecture du consentement', async (role) => {
    const w = await monter(role)
    expect(w.findComponent(VisioConsentSettings).exists()).toBe(false)
    expect(w.text()).not.toContain('Consentement visio')
    expect(lms.getVisioConsent).not.toHaveBeenCalled()
  })
})

describe('#899 — la fenêtre renvoie aux Paramètres chaque rôle qui y a l’écran', () => {
  it.each(['enseignant', 'etudiant', 'coordinateur', 'admin', 'superAdmin'])('%s : « dans Paramètres »', (role) => {
    expect(blocDeConsentement({ role }).portee).toBe(RETRAIT_PARAMETRES)
  })
  it.each([{ role: 'supradmin' }, { role: 'inconnu' }, null])('%o : sans écran, « ici »', (utilisateur) => {
    expect(blocDeConsentement(utilisateur).portee).toBe(RETRAIT_ICI)
  })
})

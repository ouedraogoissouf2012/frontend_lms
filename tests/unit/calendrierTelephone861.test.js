/**
 * #861 — le Calendrier de l'année au téléphone : la même règle que l'Emploi du temps. Le mois n'est proposé que s'il
 * tient dans l'écran ; en dessous du seuil (640 px), l'écran s'ouvre en « Liste » et le bouton « Mois » n'est pas
 * proposé ; au-delà, rien ne change (vue mois par défaut, les deux boutons).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-router', () => ({ useRoute: () => ({ path: '/calendrier', params: {}, query: {} }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/components/calendar/CalendarView.vue', () => ({
  default: { name: 'CalendarView', props: ['options', 'loading'], template: '<div data-mois />', setup(_, { expose }) { expose({ getApi: () => null }) } },
}))

import { useAuthStore } from '@/stores/auth'
import { GRILLE_LARGEUR_MIN } from '@/constants/grilleCalendrier'
import CalendrierDeLAnnee from '@/views/shared/CalendrierDeLAnnee.vue'
import { serveurFictif } from '../helpers/serveurFictif'

const VACANCES = { id: 4, type: 'vacances', titre: 'Vacances de Noël', debut: '2026-12-19', fin: '2027-01-04', portee: 'ecole', classe_ids: [] }
let serveur

function largeur(px) {
  window.matchMedia = vi.fn(() => ({ matches: px > GRILLE_LARGEUR_MIN, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
}
async function monter() {
  useAuthStore().setSession({ user: { id: 1, role: 'etudiant' }, token: 't' }, {})
  const w = mount(CalendrierDeLAnnee, { global: { stubs: { DashboardLayout: { template: '<div><slot /></div>' }, ContentLoader: true } } })
  await flushPromises()
  return w
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T09:00:00'))
  setActivePinia(createPinia())
  sessionStorage.clear()
  serveur = serveurFictif()
  serveur.servir({ 'get /lms/calendrier': [200, { success: true, data: [VACANCES] }] })
})
afterEach(() => {
  serveur.fermer()
  vi.useRealTimers()
  delete window.matchMedia
})

describe('#861 — Calendrier de l’année : le mois n’est proposé que s’il tient', () => {
  it.each([390, 600])('%i px : la liste par défaut, aucune grille, aucun bouton « Mois »', async (px) => {
    largeur(px)
    const w = await monter()
    expect(w.find('[data-mois]').exists()).toBe(false)
    expect(w.find('.cal-liste').text()).toContain('Vacances de Noël')
    expect(w.find('[data-vue="mois"]').exists()).toBe(false)
    expect(w.find('[data-vue="liste"]').attributes('aria-pressed')).toBe('true')
    w.unmount()
  })

  it('1920 px : inchangé, la grille du mois par défaut et les deux boutons', async () => {
    largeur(1920)
    const w = await monter()
    expect(w.find('[data-mois]').exists()).toBe(true)
    expect(w.find('[data-vue="mois"]').attributes('aria-pressed')).toBe('true')
    expect(w.find('[data-vue="liste"]').exists()).toBe(true)
    w.unmount()
  })
})

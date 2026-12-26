/**
 * #871-b (recette du 22/12) — la fiche d'une classe ne contredit plus ses séances.
 *
 * - SEA04 : l'onglet « Planning 0 » s'affichait à côté du TP du lendemain. Il compte la GRILLE HEBDOMADAIRE
 *   (`emploi_temps_semaine`), pas les séances : il le dit dans son nom, et sans grille il écrit « Aucune grille
 *   hebdomadaire créée », en renvoyant aux séances programmées (section « Séances à venir »).
 * - Le titre de la séance (`titre`, SeanceCalendarProjection) figure sur sa carte, la matière à côté ; sans titre,
 *   la matière seule (rien d'inventé).
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({ details: vi.fn(), upcoming: vi.fn(), etudiants: vi.fn() }))
vi.mock('@/services/lms', () => ({
  default: {
    getClasseDetails: (...a) => m.details(...a),
    getClasseDetailsLocal: (...a) => m.details(...a),
    getUpcomingSeances: (...a) => m.upcoming(...a),
    getClasseEtudiants: (...a) => m.etudiants(...a),
  },
}))
vi.mock('@/services/api', () => ({ auth: { getUser: () => ({ id: 1, role: 'admin' }) } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { role: 'admin' } }) }))
vi.mock('@/composables/useStartEvaluation', () => ({ useStartEvaluation: () => ({ ouvrirEvaluation: vi.fn() }) }))

import { useClasseDetails } from '@/composables/useClasseDetails'
import ClassePlanningTab from '@/components/classes/ClassePlanningTab.vue'
import ClasseUpcomingSeances from '@/components/classes/ClasseUpcomingSeances.vue'

// La carte du TP de demain, dans la forme de `/lms/seances/upcoming` (SeanceCalendarProjection).
const TP = {
  id: 90, titre: 'TP de demain', type_seance: 'tp',
  date_debut: '2026-12-26T09:00:00.000000Z', date_fin: '2026-12-26T11:00:00.000000Z', heure_fin_estimee: true,
  programmation: { date: '2026-12-26', heure_debut: '2026-12-26T09:00:00.000000Z', heure_fin: '2026-12-26T11:00:00.000000Z', heure_fin_estimee: true },
  matiere: { id: 5, nom: 'Mathématiques' }, classe: { id: 11, nom: '6e A' }, enseignant: { id: 40, nom: 'Awa Koné' },
  visio_enabled: false,
}

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset())
  m.details.mockResolvedValue({ success: true, data: { classe: { id: 11, nom: '6e A' }, emploi_temps_semaine: [], etudiants: [{ id: 1 }] } })
  m.upcoming.mockResolvedValue({ success: true, data: [TP] })
})

describe('SEA04 — l’onglet compte la grille hebdomadaire, et le dit', () => {
  it('son nom : « Grille hebdomadaire », jamais « Planning » seul', async () => {
    let api
    mount(defineComponent({ setup() { api = useClasseDetails(); return () => null } }), {
      global: { mocks: { $route: { params: { id: '11' }, name: 'classe-details' }, $router: { push: vi.fn(), back: vi.fn() } } },
    })
    await flushPromises()
    const onglet = api.tabs.value.find((t) => t.id === 'planning')
    expect(onglet.label).toBe('Grille hebdomadaire')
    expect(onglet.count).toBe(0)
    expect(api.seances.value).toHaveLength(1)
  })

  it('sans grille : « Aucune grille hebdomadaire créée », et le renvoi aux séances programmées', () => {
    const w = mount(ClassePlanningTab, { props: { emploiTemps: [] } })
    expect(w.text()).toContain('Aucune grille hebdomadaire créée.')
    expect(w.text()).toContain('Les séances programmées sont listées sous « Séances à venir ».')
    expect(w.text()).not.toContain('Aucun planning disponible')
  })
})

describe('la carte de séance de la fiche de classe porte son titre', () => {
  it('le titre en tête, la matière à côté', () => {
    const w = mount(ClasseUpcomingSeances, { props: { seances: [TP] }, global: { stubs: { VisioManager: true } } })
    expect(w.find('[data-test="seance-titre"]').text()).toBe('TP de demain')
    expect(w.find('[data-test="seance-matiere"]').text()).toBe('Mathématiques')
  })

  it('sans titre : la matière seule, rien d’inventé', () => {
    const w = mount(ClasseUpcomingSeances, { props: { seances: [{ ...TP, titre: null }] }, global: { stubs: { VisioManager: true } } })
    expect(w.find('[data-test="seance-titre"]').text()).toBe('Mathématiques')
    expect(w.find('[data-test="seance-matiere"]').exists()).toBe(false)
    expect(w.text()).not.toContain('null')
  })
})

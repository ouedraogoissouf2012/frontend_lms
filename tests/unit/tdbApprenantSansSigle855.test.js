/**
 * #855 (remarque n° 5 du test 2) : le tableau de bord de l'apprenant sans « N/A ».
 *
 * Constat du user (15/12) : « je vois N/A pour la moyenne » — un apprenant sans note. Forme RÉELLE du serveur
 * (lms_backend, LocalStudentDashboardReader) : `moyenne_generale` vaut null sans note, un flottant sinon (0.0 compris) ;
 * `taux_presence` vaut null (non mesuré) ; `filiere` et `niveau` valent null (le LMS ne les tient pas).
 * Sur le même écran, « Dashboard Étudiant » devient « Tableau de bord » (#782).
 */
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi } from 'vitest'

const h = vi.hoisted(() => ({ getStudentDashboard: vi.fn() }))
vi.mock('@/services/api', () => ({ auth: { getUser: () => ({ id: 1, name: 'Awa', role: 'etudiant' }) } }))
vi.mock('@/services/klassci', () => ({ klassciService: { getStudentDashboard: (...a) => h.getStudentDashboard(...a) } }))
vi.mock('@/services/cache', () => ({ readCacheStale: () => ({ data: null, fresh: false }), writeCache: () => {} }))

import DashboardWidgets from '@/components/student/DashboardWidgets.vue'

/** La forme d'une école créée depuis le LMS, apprenant inscrit, aucune note encore. */
const SANS_NOTE = {
  classe: { id: 3, name: '5e B', filiere: null, niveau: null },
  cours: [],
  quiz: [],
  notes: [],
  statistiques: { moyenne_generale: null, taux_presence: null },
}

const widgets = (dashboardData) => mount(DashboardWidgets, { props: { dashboardData } })
const valeurs = (w) => w.findAll('.stat-value').map((v) => v.text())

describe('#855 — DashboardWidgets dit ce qui manque, en français', () => {
  it('1. aucune note : « Pas encore de moyenne », jamais le sigle anglais', () => {
    const w = widgets(SANS_NOTE)
    expect(valeurs(w)[0]).toBe('Pas encore de moyenne')
    expect(w.text()).not.toMatch(/N\/A/)
  })

  it('2. une vraie moyenne de 0 reste « 0 » : une note de zéro n’est pas une absence de note', () => {
    const w = widgets({ ...SANS_NOTE, statistiques: { moyenne_generale: 0, taux_presence: null } })
    expect(valeurs(w)[0]).toBe('0')
  })

  it('3. une moyenne mesurée s’affiche telle quelle', () => {
    expect(valeurs(widgets({ ...SANS_NOTE, statistiques: { moyenne_generale: 12.75, taux_presence: 80 } }))[0]).toBe('12.75')
  })

  it('4. taux de présence non mesuré : « Pas encore mesuré », ni tiret seul ni sigle', () => {
    expect(valeurs(widgets(SANS_NOTE))[1]).toBe('Pas encore mesuré')
  })

  it('5. filière et niveau que le LMS ne tient pas : « Non renseigné »', () => {
    const profil = widgets(SANS_NOTE).findAll('.info-value').map((v) => v.text())
    expect(profil).toEqual(['5e B', 'Non renseigné', 'Non renseigné'])
  })

  it('6. statistiques absentes de la réponse : aucun sigle', () => {
    const { statistiques, ...sansStats } = SANS_NOTE
    void statistiques
    const w = widgets(sansStats)
    expect(valeurs(w).slice(0, 2)).toEqual(['Pas encore de moyenne', 'Pas encore mesuré'])
  })
})

describe('#855 — StudentDashboard : « Tableau de bord »', () => {
  it('7. le titre de l’écran est « Tableau de bord », plus « Dashboard Étudiant »', async () => {
    h.getStudentDashboard.mockResolvedValue(SANS_NOTE)
    const { default: StudentDashboard } = await import('@/views/dashboards/StudentDashboard.vue')
    const w = mount(StudentDashboard, {
      global: { stubs: { DashboardLayout: { template: '<div><slot /></div>' }, DashboardSkeleton: true }, directives: { reveal: {} } },
    })
    await flushPromises()
    expect(w.find('h1').text()).toBe('Tableau de bord')
    expect(w.text()).not.toContain('Dashboard')
    expect(w.text()).not.toMatch(/N\/A/)
  })
})

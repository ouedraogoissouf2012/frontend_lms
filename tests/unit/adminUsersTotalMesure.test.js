/**
 * /admin/users : le total n'est donné que s'il est MESURÉ.
 *
 * Revue indépendante de #505 : `measuredTotal` faisait `(etudiants ?? 0) + (enseignants ?? 0)`. #787 : ce total
 * excluait l'encadrement et l'élève sans classe, que la liste affiche (« 0 Total » avec l'admin en liste). Le total est
 * désormais LE NOMBRE DE LIGNES de la liste (`totalComptes` de useAdminUsers, testé dans totalDesComptes787.test.js),
 * `null` dès qu'une source manque. La vue le transmet tel quel, sans le recalculer.
 */
import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { describe, it, expect, vi } from 'vitest'

const etat = vi.hoisted(() => ({ total: null }))
vi.mock('@/composables/useAdminUsers', async () => {
  const { ref: r, computed: c } = await import('vue')
  return {
    useAdminUsers: () => ({
      classes: r([]), loading: r(false), loadingProgress: r(0), notices: r([]),
      counts: r({ etudiants: 6, enseignants: 2, encadrement: 1, classes: 2 }), totalComptes: c(() => etat.total),
      selectedUser: r(null), searchQuery: r(''), filterRole: r(''), filterClasse: r(''), filterStatut: r('all'), currentPage: r(1),
      sortField: r('name'), sortAsc: r(true), filteredUsers: r([]), totalPages: r(1), paginatedUsers: r([]),
      sortBy: vi.fn(), selectUser: vi.fn(), closeModal: vi.fn(), loadAllUsers: vi.fn(),
    }),
  }
})

import AdminUsers from '@/views/admin/AdminUsers.vue'
import UsersStatsCards from '@/components/admin/UsersStatsCards.vue'

const total = (valeur) => {
  etat.total = valeur
  // #648 : la vue lit la capacité de l'école dans le store d'authentification (formulaire « Nouvel utilisateur »).
  setActivePinia(createPinia())
  const w = shallowMount(AdminUsers, { global: { stubs: { DashboardLayout: { template: '<div><slot /></div>' } } } })
  return w.findComponent(UsersStatsCards).props('total')
}

describe('/admin/users — total des comptes', () => {
  it('mesuré : le nombre de lignes, transmis tel quel (jamais étudiants + enseignants)', () => {
    expect(total(9)).toBe(9)
  })

  it('non mesuré : null, jamais une somme partielle', () => {
    expect(total(null)).toBeNull()
  })
})

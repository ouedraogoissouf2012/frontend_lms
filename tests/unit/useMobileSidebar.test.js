/**
 * Tests de la logique useMobileSidebar (#H12) — services/router mockés, helpers de
 * rôle réels. Vérifie les items de navigation par rôle, la fermeture auto au
 * passage desktop, et la déconnexion.
 */
import { mount } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const getUser = vi.fn()
const logout = vi.fn().mockResolvedValue()
vi.mock('@/services/api', () => ({
  auth: { getUser: () => getUser(), logout: () => logout() }
}))

const pushMock = vi.fn()
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/teacher/seances' }),
  useRouter: () => ({ push: pushMock })
}))

import { useMobileSidebar } from '@/composables/useMobileSidebar'
import { NAV_SECTIONS } from '@/constants/navigation'

function run(isOpen = true) {
  let api
  const emitted = []
  const Host = {
    props: { isOpen: { type: Boolean, default: false } },
    emits: ['close'],
    template: '<div />',
    setup(props, { emit }) {
      api = useMobileSidebar(props, (e, ...a) => { emitted.push([e, ...a]); emit(e, ...a) })
      return {}
    }
  }
  const wrapper = mount(Host, { props: { isOpen } })
  return { api, wrapper, emitted }
}

describe('useMobileSidebar (#H12)', () => {
  beforeEach(() => {
    getUser.mockReset()
    pushMock.mockReset()
    logout.mockClear()
    window.innerWidth = 500
  })

  it('items enseignant : séances, forum, historique, paramètres', () => {
    getUser.mockReturnValue({ role: 'enseignant' })
    const paths = run().api.secondaryNavItems.value.map(i => i.path)
    // #678 : le calendrier de l'année, commun à l'élève, à l'enseignant et au coordinateur.
    // #673 : « Mes disponibilités », au tiroir comme au menu de bureau.
    expect(paths).toEqual(['/calendrier', '/teacher/seances', '/teacher/disponibilites', '/forum', '/attendance/seances', '/teacher/settings'])
  })

  // #858 : la même page porte le même nom au tiroir du téléphone et au menu de bureau (« Mes séances »).
  it('la séance du tiroir porte le libellé du menu de bureau', () => {
    getUser.mockReturnValue({ role: 'enseignant' })
    const tiroir = run().api.secondaryNavItems.value.find((i) => i.path === '/teacher/seances')
    const bureau = NAV_SECTIONS.find((s) => s.to === '/teacher/seances' && s.roles.includes('enseignant'))
    expect(bureau?.label).toBe('Mes séances')
    expect(tiroir?.label).toBe(bureau.label)
    expect(tiroir?.icon).toBe(bureau.icon)
  })

  it('items coordinateur : forum, historique, paramètres admin', () => {
    getUser.mockReturnValue({ role: 'coordinateur' })
    const paths = run().api.secondaryNavItems.value.map(i => i.path)
    expect(paths).toEqual([
      '/calendrier',
      '/forum',
      '/attendance/seances',
      // « Sessions » est gardée par `peutGererCatalogueLocal` (#605) : sans Pinia ici, la capacité est refusée.
      '/admin/settings',
    ])
  })

  it('étudiant : le seul calendrier de l’année (#678), aucun item admin', () => {
    getUser.mockReturnValue({ role: 'etudiant' })
    const { api } = run()
    expect(api.secondaryNavItems.value.map((i) => i.path)).toEqual(['/calendrier'])
    expect(api.adminNavItems.value).toEqual([])
  })

  it('supradmin plateforme : lien Institutions (jamais les écrans intra-école) — #659', () => {
    getUser.mockReturnValue({ role: 'supradmin' })
    const paths = run().api.adminNavItems.value.map(i => i.path)
    expect(paths).toEqual(['/admin/institutions', '/admin/school-requests', '/admin/audit-log'])
  })

  it('admin d\'établissement : Classes / Matières / Enseignants (pas Institutions) — #659', () => {
    getUser.mockReturnValue({ role: 'admin' })
    const paths = run().api.adminNavItems.value.map(i => i.path)
    expect(paths).toEqual([
      '/admin/classes',
      '/admin/matieres',
      '/admin/enseignants',
      '/calendrier',
    ])
  })

  it('superAdmin (admin d\'école KLASSCI) : mêmes items admin qu\'un admin — #659', () => {
    getUser.mockReturnValue({ role: 'superAdmin' })
    const paths = run().api.adminNavItems.value.map(i => i.path)
    expect(paths).toEqual([
      '/admin/classes',
      '/admin/matieres',
      '/admin/enseignants',
      '/calendrier',
    ])
  })

  it('ferme automatiquement le drawer au passage en desktop si ouvert', async () => {
    getUser.mockReturnValue({ role: 'enseignant' })
    const { api, emitted } = run(true)
    window.innerWidth = 1024
    window.dispatchEvent(new Event('resize'))
    expect(api.isMobile.value).toBe(false)
    expect(emitted).toContainEqual(['close'])
  })

  it('handleLogout déconnecte, ferme et redirige', async () => {
    getUser.mockReturnValue({ role: 'enseignant' })
    const { api, emitted } = run()
    await api.handleLogout()
    expect(logout).toHaveBeenCalled()
    expect(emitted).toContainEqual(['close'])
    expect(pushMock).toHaveBeenCalledWith('/login')
  })
})

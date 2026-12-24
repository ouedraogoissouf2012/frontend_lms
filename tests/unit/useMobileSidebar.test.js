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

  // #860 : le tiroir porte tout le menu SAUF les icônes de la barre du bas (une seule source, constants/navigation.js).
  it('items enseignant : le menu sans les icônes de la barre', () => {
    getUser.mockReturnValue({ role: 'enseignant' })
    const paths = run().api.secondaryNavItems.value.map(i => i.path)
    // #678 : le calendrier de l'année ; #673 : « Mes disponibilités » ; « Mes séances » est dans la barre (#858, #860).
    expect(paths).toEqual(['/teacher/disponibilites', '/calendrier', '/forum', '/attendance/seances', '/teacher/settings'])
  })

  // #858 : la même page porte le même nom partout (« Mes séances »). #860 : au téléphone, c'est une icône de la barre
  // du bas, qui lit la MÊME entrée du menu de bureau ; le tiroir ne la répète plus.
  it('« Mes séances » : une icône de la barre du bas (l’entrée du menu de bureau), absente du tiroir', () => {
    getUser.mockReturnValue({ role: 'enseignant' })
    const bureau = NAV_SECTIONS.find((s) => s.to === '/teacher/seances' && s.roles.includes('enseignant'))
    expect(bureau).toMatchObject({ label: 'Mes séances', barreDuBas: true })
    expect(run().api.secondaryNavItems.value.map((i) => i.path)).not.toContain('/teacher/seances')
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

  it('étudiant : calendrier (#678), forum, paramètres (le reste est dans la barre, #860), aucun item admin', () => {
    getUser.mockReturnValue({ role: 'etudiant' })
    const { api } = run()
    expect(api.secondaryNavItems.value.map((i) => i.path)).toEqual(['/calendrier', '/forum', '/student/settings'])
    expect(api.adminNavItems.value).toEqual([])
  })

  it('supradmin plateforme : ses trois entrées sont toutes dans la barre (#860), le tiroir n’a rien d’autre — #659', () => {
    getUser.mockReturnValue({ role: 'supradmin' })
    const { api } = run()
    expect(api.adminNavItems.value).toEqual([])
    expect(api.secondaryNavItems.value).toEqual([])
  })

  it('admin d\'établissement : le menu sans la barre (pas Institutions) — #659', () => {
    getUser.mockReturnValue({ role: 'admin' })
    const paths = run().api.adminNavItems.value.map(i => i.path)
    // #860 : Dashboard, Utilisateurs, Classes, Séances, Visioconférences sont dans la barre du bas.
    expect(paths).toEqual([
      '/admin/matieres',
      '/admin/enseignants',
      '/admin/evaluations/results',
      '/admin/stats',
      '/calendrier',
      '/forum',
      '/attendance/seances',
      '/admin/settings',
    ])
  })

  it('superAdmin (admin d\'école KLASSCI) : mêmes items admin qu\'un admin — #659', () => {
    getUser.mockReturnValue({ role: 'superAdmin' })
    const paths = run().api.adminNavItems.value.map(i => i.path)
    // #860 : Dashboard, Utilisateurs, Classes, Séances, Visioconférences sont dans la barre du bas.
    expect(paths).toEqual([
      '/admin/matieres',
      '/admin/enseignants',
      '/admin/evaluations/results',
      '/admin/stats',
      '/calendrier',
      '/forum',
      '/attendance/seances',
      '/admin/settings',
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

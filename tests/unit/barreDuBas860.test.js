/**
 * #860 (remarque n° 9 du test 2) : au téléphone, la barre du bas n'avait que des libellés collés, débordait de 412px
 * (11 entrées de l'apprenant, `overflow-x: auto`, `flex: 1 0 auto`) et le menu ☰ tenait sa propre liste, sans les
 * entrées de la barre. Décision du user : « Supprime les titres et garde les icônes. »
 *
 * Une seule source : `barreDuBas: true` dans src/constants/navigation.js, partagée par `partagerPourLeTelephone`
 * entre la barre (au plus 5 icônes) et le menu ☰ (tout le reste). Aucune page ne disparaît du téléphone.
 */
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'

import { useAuthStore } from '@/stores/auth'
import { BARRE_DU_BAS_MAX, NAV_SECTIONS } from '@/constants/navigation'
import { filterSectionsByRole, partagerPourLeTelephone } from '@/composables/useNavigation'
import { useMobileSidebar } from '@/composables/useMobileSidebar'
import BottomNavigation from '@/components/layout/BottomNavigation.vue'
import { BARRE_DU_BAS_860, ROLES_860 } from '../../e2e/barre-du-bas.mjs'

const TOUTES = { peutInscrireLocalement: true, peutGererCatalogueLocal: true }
const AUCUNE = { peutInscrireLocalement: false, peutGererCatalogueLocal: false }
const VOLETS = [['autonome (toutes les capacités)', TOUTES], ['KLASSCI (aucune capacité)', AUCUNE]]
const META = { true: { peut_inscrire_localement: true, peut_gerer_catalogue_local: true }, false: {} }
const chemins = (items) => items.map((i) => i.to ?? i.path)

function connecter(role, capacites = true) {
  useAuthStore().setSession({ user: { id: 1, role }, token: 't' }, META[capacites])
}

beforeEach(() => {
  setActivePinia(createPinia())
  sessionStorage.clear()
})

describe('#860 — une seule source : la barre et le menu ☰ se partagent le menu', () => {
  it('au plus 5 icônes, et aucune entrée soumise à une capacité dans la barre (même barre dans les deux volets)', () => {
    expect(BARRE_DU_BAS_MAX).toBe(5)
    expect(NAV_SECTIONS.filter((i) => i.barreDuBas && i.capacite)).toEqual([])
  })

  describe.each(VOLETS)('volet %s', (_, capacites) => {
    it.each(ROLES_860)('%s : la barre est celle décidée (la copie de l’outil E2E est la même)', (role) => {
      const { barre } = partagerPourLeTelephone(filterSectionsByRole(NAV_SECTIONS, role, capacites))
      expect(chemins(barre)).toEqual([...BARRE_DU_BAS_860[role]])
    })

    it.each(ROLES_860)('%s : barre ∪ menu = tout le menu, sans rien en double, dans l’ordre', (role) => {
      const sections = filterSectionsByRole(NAV_SECTIONS, role, capacites)
      const { barre, menu } = partagerPourLeTelephone(sections)
      expect(chemins(barre).filter((c) => chemins(menu).includes(c))).toEqual([])
      expect([...chemins(barre), ...chemins(menu)].sort()).toEqual(chemins(sections).sort())
      expect(chemins(menu)).toEqual(chemins(sections).filter((c) => !chemins(barre).includes(c)))
    })
  })

  it('plus de 5 entrées marquées : la barre en garde 5, les suivantes passent au menu (jamais de débordement)', () => {
    const sections = Array.from({ length: 8 }, (_, n) => ({ to: `/e${n}`, label: `E${n}`, icon: 'fa-home', roles: ['etudiant'], barreDuBas: n < 7 }))
    const { barre, menu } = partagerPourLeTelephone(sections)
    expect(chemins(barre)).toEqual(['/e0', '/e1', '/e2', '/e3', '/e4'])
    expect(chemins(menu)).toEqual(['/e5', '/e6', '/e7'])
  })

  it('une entrée sans chemin (un groupe) ne va jamais dans la barre', () => {
    const { barre, menu } = partagerPourLeTelephone([{ label: 'Groupe', roles: ['etudiant'], barreDuBas: true, children: [] }])
    expect(barre).toEqual([])
    expect(menu).toHaveLength(1)
  })
})

describe('#860 — le menu ☰ porte tout ce qui n’est pas dans la barre', () => {
  function tiroir() {
    let rendu
    mount({ template: '<div />', setup() { rendu = useMobileSidebar({ isOpen: true }, () => {}); return {} } })
    return rendu
  }

  it.each(ROLES_860.flatMap((r) => [[r, true], [r, false]]))('%s (capacités %s) : barre + menu ☰ = tout le menu de bureau', (role, capacites) => {
    connecter(role, capacites)
    const t = tiroir()
    const auTiroir = [...chemins(t.secondaryNavItems.value), ...chemins(t.adminNavItems.value)]
    const bureau = chemins(filterSectionsByRole(NAV_SECTIONS, role, capacites ? TOUTES : AUCUNE))
    expect(auTiroir.filter((c) => BARRE_DU_BAS_860[role].includes(c))).toEqual([])
    expect([...BARRE_DU_BAS_860[role], ...auTiroir].sort()).toEqual([...bureau].sort())
  })

  it('l’admin et le supradmin sous « Administration », les autres sous « Navigation »', () => {
    connecter('admin')
    expect(tiroir().secondaryNavItems.value).toEqual([])
    connecter('coordinateur')
    expect(tiroir().adminNavItems.value).toEqual([])
    // La forme d'une entrée du tiroir ne change pas : MobileSidebarNav la lit telle quelle.
    expect(tiroir().secondaryNavItems.value[0]).toEqual({ path: '/admin/training-sessions', icon: 'fa-flag', label: 'Sessions', badge: null })
  })
})

describe('#860 — BottomNavigation : des icônes seules, nommées, cliquables', () => {
  async function monter(role, chemin) {
    connecter(role)
    const routes = [...new Set(NAV_SECTIONS.map((i) => i.to))].map((path) => ({ path, component: { template: '<div />' } }))
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.push(chemin)
    await router.isReady()
    window.innerWidth = 390
    const w = mount(BottomNavigation, { global: { plugins: [router] } })
    await flushPromises()
    return { w, router }
  }

  it('apprenant : 5 liens, chacun nommé par son libellé, aucun texte rendu, icône cachée au lecteur d’écran', async () => {
    const { w } = await monter('etudiant', '/student/courses')
    const liens = w.findAll('nav.bottom-nav a')
    expect(liens.map((a) => a.attributes('href'))).toEqual([...BARRE_DU_BAS_860.etudiant])
    expect(liens.map((a) => a.attributes('aria-label'))).toEqual(['Dashboard', 'Mes Cours', 'Emploi du Temps', 'Évaluations', 'Mes Notes'])
    expect(w.find('nav.bottom-nav').text()).toBe('')
    for (const a of liens) expect(a.find('i').attributes('aria-hidden')).toBe('true')
  })

  it('la barre est nommée pour le lecteur d’écran', async () => {
    const { w } = await monter('enseignant', '/teacher/dashboard')
    expect(w.find('nav.bottom-nav').attributes('aria-label')).toBe('Navigation principale')
  })

  it('l’entrée de la page courante est mise en évidence (classe active, aria-current), et elle seule', async () => {
    const { w } = await monter('etudiant', '/student/courses')
    const actives = w.findAll('nav.bottom-nav a.active').map((a) => a.attributes('href'))
    const courantes = w.findAll('nav.bottom-nav a[aria-current="page"]').map((a) => a.attributes('href'))
    expect(actives).toEqual(['/student/courses'])
    expect(courantes).toEqual(['/student/courses'])
  })

  it('toucher une icône mène à sa page', async () => {
    const { w, router } = await monter('admin', '/admin/dashboard')
    await w.find('a[href="/admin/classes"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/admin/classes')
    expect(w.findAll('nav.bottom-nav a.active').map((a) => a.attributes('href'))).toEqual(['/admin/classes'])
  })

  it('supradmin : ses trois icônes', async () => {
    const { w } = await monter('supradmin', '/admin/institutions')
    expect(w.findAll('nav.bottom-nav a').map((a) => a.attributes('href'))).toEqual([...BARRE_DU_BAS_860.supradmin])
  })
})

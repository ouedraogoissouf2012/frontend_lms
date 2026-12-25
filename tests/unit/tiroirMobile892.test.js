/**
 * #892 — au téléphone :
 *   1. le tiroir ☰ n'affiche pas le titre d'une section sans entrée. Avant : l'admin lisait « Navigation » sans rien en
 *      dessous (ses entrées sont sous « Administration ») ; le supradmin, dont toutes les entrées sont dans la barre du
 *      bas (#860), un tiroir où « Navigation » était vide.
 *   2. la cloche et l'avatar de l'en-tête restent côte à côte. Avant : leur conteneur portait la classe `.header-actions`,
 *      que la règle mobile globale (src/assets/styles/mobile/_navigation.css) empile en colonne et dont elle étire chaque
 *      enfant à toute la largeur (`!important`, au-dessus du style du composant).
 * jsdom n'applique pas la cascade des feuilles globales : le test lit leurs règles À LA SOURCE et demande à l'élément
 * rendu lesquelles le visent (`Element.matches`). Le rendu réel est mesuré par l'E2E (e2e/parcours-tiroir-mobile.mjs).
 */
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const getUser = vi.fn()
vi.mock('@/services/api', () => ({
  auth: { getUser: () => getUser(), logout: vi.fn().mockResolvedValue() }
}))
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/' }),
  useRouter: () => ({ push: vi.fn() })
}))

import MobileSidebarNav from '@/components/layout/mobile/MobileSidebarNav.vue'
import MobileSidebar from '@/components/layout/MobileSidebar.vue'
import MobileHeader from '@/components/layout/MobileHeader.vue'

const lien = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const ENTREE = { path: '/admin/matieres', icon: 'fa-book', label: 'Matières', badge: null }
const titres = (w) => w.findAll('.section-title').map((h) => h.text())
/** Chaque section rendue : son titre et le nombre de ses entrées (liens et boutons). */
const sections = (w) => w.findAll('.nav-section').map((s) => ({ titre: s.find('.section-title').text(), entrees: s.findAll('a, button').length }))

beforeEach(() => {
  window.innerWidth = 390
  getUser.mockReset()
})

describe('#892 — le tiroir ☰ n’affiche pas le titre d’une section sans entrée', () => {
  const monterNav = (props) => mount(MobileSidebarNav, { props, global: { stubs: { RouterLink: lien } } })

  it('l’admin : ses entrées sous « Administration », aucun titre « Navigation » vide', () => {
    expect(titres(monterNav({ secondaryNavItems: [], adminNavItems: [ENTREE] }))).toEqual(['Administration', 'Compte'])
  })

  it('aucune entrée de navigation (le supradmin) : « Compte » seul, avec sa Déconnexion', () => {
    const w = monterNav({ secondaryNavItems: [], adminNavItems: [] })
    expect(titres(w)).toEqual(['Compte'])
    expect(w.find('button.logout-link').text()).toContain('Déconnexion')
  })

  it.each(['supradmin', 'admin', 'coordinateur', 'enseignant', 'etudiant'])('%s : chaque titre du tiroir est suivi d’au moins une entrée', (role) => {
    getUser.mockReturnValue({ role })
    const w = mount(MobileSidebar, { props: { isOpen: true }, global: { stubs: { RouterLink: lien } } })
    const lues = sections(w)
    expect(lues.at(-1)?.titre).toBe('Compte')
    expect(lues.filter((s) => s.entrees === 0).map((s) => s.titre), 'titres sans entrée').toEqual([])
  })
})

/** Les règles des feuilles mobiles globales (le baril src/assets/styles/mobile-responsive.css et ses partiels). */
function reglesMobiles() {
  const dossier = resolve(process.cwd(), 'src/assets/styles')
  const partiels = [...readFileSync(resolve(dossier, 'mobile-responsive.css'), 'utf8').matchAll(/^@import ['"](.+)['"];$/gm)]
    .map((m) => resolve(dossier, m[1]))
  return partiels.flatMap((f) => {
    const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      fichier: basename(f), selecteurs: m[1].split(',').map((s) => s.trim()).filter(Boolean), corps: m[2],
    }))
  })
}

/** Le sélecteur vise l'élément (un pseudo-élément, que jsdom refuse, ne vise aucun élément). */
function vise(el, selecteur) {
  try {
    return el.matches(selecteur)
  } catch {
    return false
  }
}

const EMPILE = /(^|[;\s])flex-direction\s*:\s*column/
const ETIRE = /(^|[;\s])width\s*:\s*100%/

describe('#892 — la cloche et l’avatar de l’en-tête restent côte à côte', () => {
  it('aucune règle mobile globale n’empile leur conteneur ni ne les étire à toute la largeur', () => {
    getUser.mockReturnValue({ role: 'enseignant', name: 'Jane Doe' })
    const w = mount(MobileHeader, { attachTo: document.body, global: { stubs: { RouterLink: lien } } })
    try {
      const cloche = w.find('button[aria-label="Notifications"]').element
      const avatar = w.find('button[aria-label="Profil"]').element
      expect(avatar.parentElement, 'la cloche et l’avatar dans le même conteneur').toBe(cloche.parentElement)
      const regles = reglesMobiles()
      const qui = (filtre, elements) => regles.filter((r) => filtre.test(r.corps))
        .flatMap((r) => r.selecteurs.filter((s) => elements.some((el) => vise(el, s))).map((s) => `${r.fichier} : ${s}`))
      expect(qui(EMPILE, [cloche.parentElement]), 'règles qui empilent la cloche et l’avatar en colonne').toEqual([])
      expect(qui(ETIRE, [cloche, avatar]), 'règles qui étirent la cloche ou l’avatar à toute la largeur').toEqual([])
    } finally {
      w.unmount()
    }
  })
})

/**
 * Test de rendu EnseignantsStatsCards (#G1 ≤300) : les compteurs affichés dans l'ordre.
 *
 * #869 (recette du 22/12) : chaque libellé s'accorde à son nombre (ENS08) ; « Actifs » devient « Affectés » et les
 * comptes activés se comptent à part, là où l'activation est suivie (ENS07).
 */
import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import EnseignantsStatsCards from '@/components/admin/EnseignantsStatsCards.vue'

const libelles = (w) => w.findAll('.stat-label').map((n) => n.text())

describe('EnseignantsStatsCards (#G1)', () => {
  it('affiche les 4 compteurs, au pluriel', () => {
    const w = mount(EnseignantsStatsCards, {
      props: { enseignants: 12, totalMatieres: 30, totalClasses: 18, affectes: 9 },
    })
    expect(w.findAll('.stat-card')).toHaveLength(4)
    expect(w.findAll('.stat-value').map(n => n.text())).toEqual(['12', '30', '18', '9'])
    expect(libelles(w)).toEqual(['Enseignants', 'Matières assignées', 'Classes assignées', 'Affectés'])
  })
})

describe('#869 — ENS08 : chaque compteur s’accorde', () => {
  it('« 1 enseignant », « 1 classe assignée » : le singulier à 1, et à 0', () => {
    const w = mount(EnseignantsStatsCards, { props: { enseignants: 1, totalMatieres: 3, totalClasses: 1, affectes: 0 } })
    expect(libelles(w)).toEqual(['Enseignant', 'Matières assignées', 'Classe assignée', 'Affecté'])
  })

  it('un compteur non mesuré (« — ») garde le pluriel', () => {
    const w = mount(EnseignantsStatsCards, { props: { enseignants: null, totalMatieres: null, totalClasses: null, affectes: null } })
    expect(libelles(w)).toEqual(['Enseignants', 'Matières assignées', 'Classes assignées', 'Affectés'])
  })
})

describe('#869 — ENS07 : « Comptes activés », distinct d’« Affectés »', () => {
  it('l’école suit l’activation : une cinquième carte, accordée', () => {
    const w = mount(EnseignantsStatsCards, {
      props: { enseignants: 2, totalMatieres: 3, totalClasses: 1, affectes: 2, comptesActives: 1, suiviDesComptes: true },
    })
    const carte = w.find('[data-compteur="comptes-actives"]')
    expect(carte.find('.stat-value').text()).toBe('1')
    expect(carte.find('.stat-label').text()).toBe('Compte activé')
    expect(w.find('[data-compteur="affectes"] .stat-value').text()).toBe('2')
  })

  it('« 0 compte activé » avant la première activation ; « — » si non mesuré', () => {
    const avant = mount(EnseignantsStatsCards, { props: { enseignants: 1, affectes: 1, comptesActives: 0, suiviDesComptes: true } })
    expect(avant.find('[data-compteur="comptes-actives"]').text()).toContain('0')
    expect(avant.find('[data-compteur="comptes-actives"] .stat-label').text()).toBe('Compte activé')
    const inconnu = mount(EnseignantsStatsCards, { props: { enseignants: 1, comptesActives: null, suiviDesComptes: true } })
    expect(inconnu.find('[data-compteur="comptes-actives"] .stat-value').text()).toContain('—')
  })

  it('l’école ne suit pas l’activation (KLASSCI) : pas de carte', () => {
    const w = mount(EnseignantsStatsCards, { props: { enseignants: 2, comptesActives: null } })
    expect(w.find('[data-compteur="comptes-actives"]').exists()).toBe(false)
  })
})

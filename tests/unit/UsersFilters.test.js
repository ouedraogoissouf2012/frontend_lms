/**
 * Test de rendu UsersFilters (#G1 ≤300) : v-model recherche/rôle/classe + options.
 *
 * La fixture de classe reproduit la forme RÉELLE de `/proxy/classes`
 * (`{id, name, libelle:null}`). L'ancienne inventait un champ `nom` : le test
 * passait au vert pendant que l'écran affichait 17 options aux libellés vides.
 */
import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import UsersFilters from '@/components/admin/UsersFilters.vue'
import { ROLES } from '@/constants/roles'

const REAL_CLASSE = { id: 1, name: 'B2 COM', libelle: null }

const mountFilters = (props = {}) =>
  mount(UsersFilters, {
    props: { search: '', role: 'all', classe: 'all', classes: [REAL_CLASSE], ...props },
  })

describe('UsersFilters (#G1)', () => {
  it('rend le libellé réel des classes (champ `name`, pas `nom`)', () => {
    const w = mountFilters()
    const options = w.findAll('select')[1].findAll('option').map(o => o.text())
    expect(options).toEqual(['Toutes les classes', 'B2 COM'])
    // #787 : rôle, classe, puis statut d'activation.
    expect(w.findAll('select')).toHaveLength(3)
  })

  it('n’affiche jamais une option vide, même sans libellé exploitable', () => {
    const w = mountFilters({ classes: [{ id: 7 }] })
    const options = w.findAll('select')[1].findAll('option').map(o => o.text())
    // Une ligne blanche est inutilisable : l'entrée reste sélectionnable.
    expect(options).toEqual(['Toutes les classes', 'Classe 7'])
  })

  it('met à jour les v-model search et role', async () => {
    const w = mountFilters()
    await w.find('.search-input').setValue('marcel')
    expect(w.emitted('update:search')[0]).toEqual(['marcel'])
    await w.findAll('select')[0].setValue('etudiant')
    expect(w.emitted('update:role')[0]).toEqual(['etudiant'])
  })

  it('émet l’identifiant de classe sélectionné', async () => {
    const w = mountFilters()
    const classeSelect = w.findAll('select')[1]
    await classeSelect.setValue(1)
    expect(w.emitted('update:classe')[0]).toEqual([1])
  })
  it('#787 : le statut d’activation, en troisième ; il émet sa valeur', async () => {
    const w = mountFilters()
    const statut = w.find('[data-test="filtre-statut"]')
    expect(w.findAll('select')[2].element).toBe(statut.element)
    expect(statut.findAll('option').map(o => o.text())).toEqual(['Tous les statuts', 'Actif', 'En attente d’activation'])
    await statut.setValue('en_attente')
    expect(w.emitted('update:statut')[0]).toEqual(['en_attente'])
  })

  it('propose les rôles d’encadrement, pas seulement les deux populations KLASSCI', async () => {
    const w = mountFilters()
    const options = w.findAll('select')[0].findAll('option')

    // Coordinateurs et administrateurs existent bien en base LMS, mais restaient
    // infiltrables : sans ces entrées, aucun moyen d'isoler l'encadrement dans
    // l'annuaire — la population était invisible ET non filtrable.
    expect(options.map(o => o.text())).toEqual([
      'Tous les rôles', 'Étudiants', 'Enseignants', 'Coordinateurs', 'Administrateurs',
    ])

    await w.findAll('select')[0].setValue(ROLES.COORDINATEUR)
    expect(w.emitted('update:role')[0]).toEqual([ROLES.COORDINATEUR])
  })
})

/**
 * Test de rendu de ClasseMatieresTab (#H9). Affiche la table et emet
 * view-matiere au clic sur Voir details.
 */
import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import ClasseMatieresTab from '@/components/classes/ClasseMatieresTab.vue'

describe('ClasseMatieresTab (#H9)', () => {
  it('affiche un message quand vide (#870, ENS09)', () => {
    const w = mount(ClasseMatieresTab, { props: { matieres: [] } })
    expect(w.text()).toContain('Cette classe n’a pas encore de matière.')
    expect(w.text()).not.toContain('Aucune matière disponible')
  })

  it('rend une ligne par matiere et emet view-matiere', async () => {
    const w = mount(ClasseMatieresTab, { props: { matieres: [{ id: 3, nom: 'Maths', code: 'MAT', coefficient: 2 }] } })
    expect(w.find('table').exists()).toBe(true)
    expect(w.text()).toContain('Maths')
    await w.find('button').trigger('click')
    expect(w.emitted('view-matiere')[0]).toEqual([3])
  })

  describe('colonne Enseignants — affichee seulement si la donnee existe', () => {
    /**
     * Forme REELLE de /lms/classes/{id} -> data.matieres_disponibles :
     * { id, nom, code, coefficient, couleur, heures, source }. Aucune cle
     * d'enseignant. La colonne affichait pourtant « Non assigne » sur chaque
     * ligne : une affirmation sans mesure, potentiellement fausse.
     */
    const SANS_ENSEIGNANTS = [
      { id: 3, nom: 'Anglais', code: 'ID5356', coefficient: 1, source: 'catalogue_global' },
      { id: 1, nom: 'Marketing digital', code: 'ID2345', coefficient: 1, source: 'catalogue_global' },
    ]

    const AVEC_ENSEIGNANTS = [
      { id: 3, nom: 'Anglais', code: 'ID5356', coefficient: 1, enseignants: [{ nom: 'BEDE ABEL' }] },
    ]

    const entetes = (matieres) =>
      mount(ClasseMatieresTab, { props: { matieres } }).findAll('th').map((th) => th.text())

    it('masque la colonne quand aucune matiere ne porte d enseignant', () => {
      const th = entetes(SANS_ENSEIGNANTS)

      // #870 (ENS12) : ni code ni coefficient dans cette vue.
      expect(th).toEqual(['Matière', 'Actions'])
      expect(th).not.toContain('Enseignant')
    })

    it('n affirme plus « Non assigne » sans donnee', () => {
      const w = mount(ClasseMatieresTab, { props: { matieres: SANS_ENSEIGNANTS } })

      // « Non assigne » se lit comme un fait : « cette matiere n'a pas
      // d'enseignant ». Or la source ne dit rien a ce sujet.
      expect(w.text()).not.toContain('Non assigné')
    })

    it('affiche la colonne des que la donnee est presente', () => {
      const w = mount(ClasseMatieresTab, { props: { matieres: AVEC_ENSEIGNANTS } })

      expect(entetes(AVEC_ENSEIGNANTS)).toEqual(['Matière', 'Enseignant', 'Actions'])
      expect(w.text()).toContain('BEDE ABEL')
    })

    it('garde une cellule vide pour une matiere sans enseignant parmi d autres', () => {
      // Colonne affichee (une matiere la porte), mais on n'invente rien pour
      // celles qui ne l'ont pas.
      const w = mount(ClasseMatieresTab, {
        props: { matieres: [...AVEC_ENSEIGNANTS, { id: 9, nom: 'Algo', code: 'A1', coefficient: 1 }] },
      })
      const lignes = w.findAll('tbody tr')

      expect(lignes[1].findAll('td')[1].text()).toBe('')
    })
  })

  // #870 (recette du 22/12, ENS11, ENS12) : pour la gestion, les actions sur la ligne ; ni code ni coefficient.
  describe('#870 — la gestion agit sur la ligne', () => {
    const PROGRAMME = [
      { id: 3, nom: 'Algorithmique', code: 'ALG', coefficient: 2, coefficient_classe: 4, enseignants: [{ id: 7, nom: 'Aminata Kouamé' }] },
      { id: 4, nom: 'Bases de données', code: 'BDD', coefficient: 1, coefficient_classe: null, enseignants: [] },
    ]
    const gestion = () => mount(ClasseMatieresTab, { props: { matieres: PROGRAMME, gerable: true } })

    it('Matière, Enseignant, Actions ; « Sans enseignant » se lit sur une ligne sans désignation', () => {
      const w = gestion()
      expect(w.findAll('th').map((th) => th.text())).toEqual(['Matière', 'Enseignant', 'Actions'])
      expect(w.findAll('[data-test="enseignant-de-la-ligne"]').map((c) => c.text())).toEqual(['Aminata Kouamé', 'Sans enseignant'])
      expect(w.text()).not.toContain('ALG')
      expect(w.text()).not.toContain('propre à la classe')
    })

    it('« Changer d’enseignant » et « Retirer de cette classe » émettent la ligne', async () => {
      const w = gestion()
      await w.findAll('[data-test="changer-enseignant"]')[0].trigger('click')
      await w.findAll('[data-test="retirer-de-la-classe"]')[1].trigger('click')
      expect(w.emitted('changer')[0][0]).toMatchObject({ id: 3 })
      expect(w.emitted('retirer')[0][0]).toMatchObject({ id: 4 })
    })

    it('hors gestion : « Voir détails » seulement', () => {
      const w = mount(ClasseMatieresTab, { props: { matieres: PROGRAMME } })
      expect(w.find('[data-test="changer-enseignant"]').exists()).toBe(false)
      expect(w.find('[data-test="retirer-de-la-classe"]').exists()).toBe(false)
      expect(w.findAll('button').map((b) => b.text())).toEqual(['Voir détails →', 'Voir détails →'])
    })
  })
})

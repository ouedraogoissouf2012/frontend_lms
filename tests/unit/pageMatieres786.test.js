/**
 * #786 (remarque n° 8 du test du 12/12) — la page des matières, une mise en page soignée.
 *
 * Avant : le formulaire « Nouvelle matière » était toujours déplié au-dessus de la liste, cinq champs sur une colonne,
 * « Coefficient » et « Crédit » en pleine largeur et sans explication ; le tableau criait ses en-têtes en capitales et
 * montrait deux colonnes de « - » dans une école sans filières. Attendu (ARRÊT 1 validé) : une page de liste, un
 * bouton qui ouvre le formulaire en panneau pleine largeur (#778), une grille, des nombres courts avec − et +, une aide
 * qui dit ce que sont un coefficient et un crédit, la réussite dite près du formulaire et la matière créée mise en
 * évidence dans la liste ; un tableau lisible.
 *
 * Hors périmètre : l'en-tête et le fil d'Ariane (#782), la migration générale vers ChampFormulaire (#808).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { computed, defineComponent, h, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'

const s = vi.hoisted(() => ({ creerMatiere: vi.fn(), loadMatieres: vi.fn(), liste: null }))
vi.mock('@/services/localCatalogue', () => ({ localCatalogueService: { creerMatiere: (...a) => s.creerMatiere(...a) } }))
vi.mock('@/composables/useAdminMatieres', () => ({
  useAdminMatieres: () => ({
    filieres: ref([]), niveaux: ref([]), loading: ref(false), error: ref(null), canRetry: ref(false),
    filters: ref({ search: '', filiere_id: '', niveau_id: '' }), showNiveauModal: ref(false), selectedNiveau: ref(null),
    showMatiereModal: ref(false), selectedMatiere: ref(null), filteredMatieres: computed(() => s.liste.value),
    stats: computed(() => ({})), statsMesurees: computed(() => false),
    closeNiveauModal: vi.fn(), viewMatiereDetails: vi.fn(), closeMatiereModal: vi.fn(),
    loadMatieres: (...a) => s.loadMatieres(...a), refreshData: vi.fn(), resetFilters: vi.fn(),
  }),
}))

import AdminMatieres from '@/views/admin/AdminMatieres.vue'
import MatiereCreation from '@/components/admin/MatiereCreation.vue'
import MatiereModification from '@/components/admin/MatiereModification.vue'
import MatieresTable from '@/components/admin/MatieresTable.vue'

const AIDE_COEFFICIENT = 'Poids de la matière dans la moyenne générale (1 à 20).'
const AIDE_CREDIT = 'Crédits ECTS de la matière (1 à 60).'
const Fente = defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) })

const SANS_FILIERE = [
  { id: 7, nom: 'Algèbre', coefficient: 3, combinaisons: [], edition: { libelle: 'Algèbre', coefficient: 3, credit: 2 } },
  { id: 8, nom: 'Histoire', coefficient: 2, combinaisons: [] },
]

function capacite(valeur) {
  useAuthStore().meta = { peut_gerer_catalogue_local: valeur }
}
const monterPage = () => mount(AdminMatieres, {
  attachTo: document.body,
  global: { stubs: { DashboardLayout: Fente, MatiereModals: true, MatieresFilters: true, ContentLoader: true } },
})
const boutonNouvelle = (w) => w.find('[data-test="nouvelle-matiere"]')
const champ = (w, nom) => w.find(`[data-champ="${nom}"]`)
const decrit = (w, nom) => champ(w, nom).attributes('aria-describedby').split(' ')
  .map((id) => document.getElementById(id)?.textContent ?? w.find(`#${id}`).text()).join(' ')

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().user = { id: 1, name: 'Admin fictif', role: 'admin' }
  s.creerMatiere.mockReset()
  s.loadMatieres.mockReset()
  s.liste = ref(SANS_FILIERE)
  document.body.innerHTML = ''
})

describe('#786 — une page de liste ; « Nouvelle matière » ouvre le formulaire', () => {
  it('l’actualisation : un bouton nommé « Actualiser la liste », sur la ligne de « Nouvelle matière », hors de la règle mobile qui étire', () => {
    capacite(true)
    const w = monterPage()
    const actualiser = w.get('button[aria-label="Actualiser la liste"]')
    // `src/assets/styles/mobile/_navigation.css` met chaque enfant de `.header-actions` à 100 % de large au téléphone
    // (`!important`) : le bouton carré y devenait un long rectangle vide. Ses deux boutons vivent ailleurs.
    expect(actualiser.element.parentElement).toBe(boutonNouvelle(w).element.parentElement)
    expect(actualiser.element.parentElement.classList.contains('header-actions')).toBe(false)
    w.unmount()
  })

  it('au chargement : aucun formulaire, un bouton « Nouvelle matière » replié', () => {
    capacite(true)
    const w = monterPage()
    expect(w.find('form.matiere-creation').exists()).toBe(false)
    expect(boutonNouvelle(w).text()).toContain('Nouvelle matière')
    expect(boutonNouvelle(w).attributes('aria-expanded')).toBe('false')
    w.unmount()
  })

  it('le clic ouvre le panneau, le focus va sur « Libellé » ; « Fermer » le replie et rend le focus au bouton', async () => {
    capacite(true)
    const w = monterPage()
    await boutonNouvelle(w).trigger('click')
    await flushPromises()
    const form = w.find('form.matiere-creation')
    expect(form.exists()).toBe(true)
    expect(boutonNouvelle(w).attributes('aria-expanded')).toBe('true')
    expect(boutonNouvelle(w).attributes('aria-controls')).toBe(form.attributes('id'))
    expect(document.activeElement).toBe(champ(w, 'libelle').element)

    await w.find('[data-test="fermer-nouvelle-matiere"]').trigger('click')
    await flushPromises()
    expect(w.find('form.matiere-creation').exists()).toBe(false)
    expect(document.activeElement).toBe(boutonNouvelle(w).element)
    w.unmount()
  })

  it.each([false, undefined])('école sans catalogue local (%s) : ni bouton ni panneau', (v) => {
    capacite(v)
    const w = monterPage()
    expect(boutonNouvelle(w).exists()).toBe(false)
    expect(w.find('form.matiere-creation').exists()).toBe(false)
    w.unmount()
  })

  it('une création réussie : dite DANS le panneau, la ligne créée mise en évidence, le panneau reste ouvert et vidé', async () => {
    capacite(true)
    s.creerMatiere.mockResolvedValue({ data: { id: 7, libelle: 'Algèbre', coefficient: 3, credit: 2 } })
    const w = monterPage()
    await boutonNouvelle(w).trigger('click')
    await champ(w, 'libelle').setValue('Algèbre')
    await w.find('form.matiere-creation').trigger('submit')
    await flushPromises()

    const annonce = w.find('form.matiere-creation [role="status"]')
    expect(annonce.text()).toBe('Matière « Algèbre » créée (coefficient 3, crédit 2). Elle est mise en évidence dans la liste.')
    expect(s.loadMatieres).toHaveBeenCalledWith(true)
    expect(w.find('[data-matiere-id="7"]').classes()).toContain('ligne-en-evidence')
    expect(w.find('[data-matiere-id="8"]').classes()).not.toContain('ligne-en-evidence')
    expect(w.find('form.matiere-creation').exists()).toBe(true)
    expect(champ(w, 'libelle').element.value).toBe('')
    w.unmount()
  })
})

describe('#786 — le formulaire en grille', () => {
  it('Libellé et Code, puis Coefficient et Crédit, sur deux colonnes ; la Description en pleine largeur', () => {
    const w = mount(MatiereCreation)
    const grille = w.findComponent({ name: 'FormGrid' })
    expect(grille.exists()).toBe(true)
    expect(grille.props('colonnes')).toBe(2)
    const ordre = grille.findAll('[data-champ]').map((c) => c.attributes('data-champ'))
    expect(ordre).toEqual(['libelle', 'code', 'coefficient', 'credit', 'description'])
    expect(champ(w, 'description').element.closest('.form-grid__pleine')).not.toBeNull()
  })

  it('l’aide dit ce que sont un coefficient et un crédit, reliée à la saisie', () => {
    const w = mount(MatiereCreation, { attachTo: document.body })
    expect(decrit(w, 'coefficient')).toContain(AIDE_COEFFICIENT)
    expect(decrit(w, 'credit')).toContain(AIDE_CREDIT)
    w.unmount()
  })

  it('#660 hérite de la même aide (CHAMPS_DU_FORMULAIRE partagé), sans changer sa mise en page', () => {
    const w = mount(MatiereModification, { attachTo: document.body, props: { matiere: SANS_FILIERE[0] } })
    expect(decrit(w, 'coefficient')).toContain(AIDE_COEFFICIENT)
    expect(decrit(w, 'credit')).toContain(AIDE_CREDIT)
    expect(w.findComponent({ name: 'FormGrid' }).exists()).toBe(false)
    w.unmount()
  })
})

describe('#786 — Coefficient et Crédit : des nombres courts avec − et +', () => {
  const bouton = (w, libelle) => w.find(`button[aria-label="${libelle}"]`)

  it('+ puis − : 1 → 2 → 1 ; à 1, « − » est inactif et sans effet', async () => {
    const w = mount(MatiereCreation)
    expect(champ(w, 'coefficient').element.value).toBe('1')
    expect(bouton(w, 'Diminuer le coefficient').attributes('aria-disabled')).toBe('true')
    await bouton(w, 'Diminuer le coefficient').trigger('click')
    expect(champ(w, 'coefficient').element.value).toBe('1')
    await bouton(w, 'Augmenter le coefficient').trigger('click')
    expect(champ(w, 'coefficient').element.value).toBe('2')
    await bouton(w, 'Diminuer le coefficient').trigger('click')
    expect(champ(w, 'coefficient').element.value).toBe('1')
  })

  it.each([['coefficient', 'le coefficient', '20'], ['credit', 'le crédit', '60']])('%s à sa borne haute (%s, %s) : « + » est inactif et sans effet', async (nom, article, max) => {
    const w = mount(MatiereCreation)
    await champ(w, nom).setValue(max)
    const plus = bouton(w, `Augmenter ${article}`)
    expect(plus.attributes('aria-disabled')).toBe('true')
    await plus.trigger('click')
    expect(champ(w, nom).element.value).toBe(max)
  })

  it('la saisie reste un champ court et numérique', () => {
    const w = mount(MatiereCreation)
    for (const nom of ['coefficient', 'credit']) {
      expect(champ(w, nom).attributes('inputmode')).toBe('numeric')
      expect(champ(w, nom).attributes('size')).toBe('4')
    }
  })

  it('une saisie libre hors bornes (25) : refusée SOUS le champ, sans appel (R1, R2)', async () => {
    const w = mount(MatiereCreation, { attachTo: document.body })
    await champ(w, 'libelle').setValue('Physique')
    await champ(w, 'coefficient').setValue('25')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(decrit(w, 'coefficient')).toContain('Indiquez un coefficient entier, de 1 à 20.')
    expect(s.creerMatiere).not.toHaveBeenCalled()
    w.unmount()
  })
})

describe('#786 — un tableau lisible', () => {
  it('les en-têtes en casse normale', () => {
    const avec = [{ id: 1, nom: 'Maths', coefficient: 4, combinaisons: [{ filiere: { nom: 'Scientifique' }, niveau: { nom: '6e' } }] }]
    const w = mount(MatieresTable, { props: { matieres: avec } })
    expect(w.findAll('th').map((t) => t.text())).toEqual(['Matière', 'Filière(s)', 'Niveaux d’étude', 'Coefficient', 'Actions'])
  })

  it('une école sans filières ni niveaux : ces deux colonnes sont masquées', () => {
    const w = mount(MatieresTable, { props: { matieres: SANS_FILIERE } })
    expect(w.findAll('th').map((t) => t.text())).toEqual(['Matière', 'Coefficient', 'Actions'])
    expect(w.findAll('tbody tr')[0].findAll('td')).toHaveLength(3)
  })

  it('une seule ligne qui porte une filière suffit à montrer la colonne', () => {
    const mixte = [...SANS_FILIERE, { id: 9, nom: 'Chimie', combinaisons: [{ filiere: { nom: 'Scientifique' } }] }]
    const w = mount(MatieresTable, { props: { matieres: mixte } })
    expect(w.findAll('th').map((t) => t.text())).toEqual(['Matière', 'Filière(s)', 'Coefficient', 'Actions'])
  })

  it('« Modifier » est un bouton clair : son texte et son icône, pour une matière modifiable', () => {
    const w = mount(MatieresTable, { props: { matieres: SANS_FILIERE, modifiable: true } })
    const modifier = w.find('[data-matiere-id="7"] [data-test="modifier-matiere"]')
    expect(modifier.text()).toBe('Modifier')
    expect(modifier.find('svg').exists()).toBe(true)
    expect(w.find('[data-matiere-id="8"] [data-test="modifier-matiere"]').exists()).toBe(false)
  })
})

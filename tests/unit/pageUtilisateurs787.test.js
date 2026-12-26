/**
 * #787 (remarque n° 9 du test du 12/12) — la page des utilisateurs : une liste, un formulaire soigné.
 *
 * Attendu (ARRÊT 1 validé) : « Nouvel utilisateur » ouvre le formulaire en panneau pleine largeur (#778) ; Nom et
 * Courriel sur une ligne, le Rôle avec une aide PAR RÔLE (les permissions du serveur, PermissionsDuRole) ; après la
 * création, l'annonce dans le panneau, le compte mis en évidence dans la liste (apparié par courriel), et pour un
 * enseignant l'étape suivante : le rattacher à une matière d'une classe. Des compteurs justes et expliqués.
 *
 * Les points « mot de passe » de #787 sont CADUCS : depuis #788 (lms#1883), le compte est activé par un lien et
 * personne ne choisit le mot de passe d'autrui. Un test le garde.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { computed, defineComponent, h, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'

const s = vi.hoisted(() => ({ creerCompte: vi.fn(), loadAllUsers: vi.fn(), push: vi.fn(), lignes: null, counts: null, total: null }))
vi.mock('@/services/adminUsers', () => ({ creerCompte: (...a) => s.creerCompte(...a) }))
vi.mock('vue-router', async (importOriginal) => ({ ...(await importOriginal()), useRouter: () => ({ push: s.push }) }))
vi.mock('@/composables/useAdminUsers', () => ({
  useAdminUsers: () => ({
    classes: ref([]), loading: ref(false), loadingProgress: ref(''), counts: computed(() => s.counts.value), notices: ref([]),
    selectedUser: ref(null), searchQuery: ref(''), filterRole: ref('all'), filterClasse: ref('all'), filterStatut: ref('all'),
    currentPage: ref(1), sortField: ref('name'), sortAsc: ref(true), filteredUsers: computed(() => s.lignes.value),
    totalPages: ref(1), paginatedUsers: computed(() => s.lignes.value), totalComptes: computed(() => s.total.value),
    sortBy: vi.fn(), selectUser: vi.fn(), closeModal: vi.fn(), loadAllUsers: (...a) => s.loadAllUsers(...a), peutReessayer: () => true,
    allerAuCourriel: vi.fn(),
  }),
}))

import AdminUsers from '@/views/admin/AdminUsers.vue'
import CompteCreation from '@/components/admin/CompteCreation.vue'
import UsersStatsCards from '@/components/admin/UsersStatsCards.vue'

const Fente = defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) })
const LIGNES = [
  { _uid: 'a1', name: 'Ada Admin', email: 'ada@e.com', role: 'admin', activation_en_attente: null },
  { _uid: 'e1', name: 'Zoé Prof', email: 'zoe@e.com', role: 'enseignant', activation_en_attente: true },
]
const AIDES = {
  coordinateur: 'Gère les comptes, les classes et les séances, fait l’appel, traite les absences et suit le pilotage de l’école.',
  enseignant: 'Rédige ses leçons et ses évaluations, programme et anime ses séances en visio, fait l’appel de ses séances, saisit les notes.',
  etudiant: 'Rejoint ses classes, émarge aux séances et justifie ses absences.',
}

function capacite(valeur, catalogue = valeur) {
  useAuthStore().meta = { peut_inscrire_localement: valeur, peut_gerer_catalogue_local: catalogue }
}
const monter = () => mount(AdminUsers, {
  attachTo: document.body,
  global: { stubs: { DashboardLayout: Fente, UserDetailModal: true, CompteActions: true, RouterLink: RouterLinkStub } },
})
const bouton = (w) => w.find('[data-test="nouvel-utilisateur"]')
const champ = (w, nom) => w.find(`[data-champ="${nom}"]`)
const decrit = (w, nom) => champ(w, nom).attributes('aria-describedby').split(' ')
  .map((id) => document.getElementById(id)?.textContent ?? '').join(' ')

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().user = { id: 1, name: 'Ada Admin', role: 'admin' }
  s.creerCompte.mockReset()
  s.loadAllUsers.mockReset()
  s.push.mockReset()
  s.lignes = ref(LIGNES)
  s.counts = ref({ etudiants: 0, enseignants: 1, encadrement: 1, classes: 0 })
  s.total = ref(2)
  document.body.innerHTML = ''
})

describe('#787 — une page de liste ; « Nouvel utilisateur » ouvre le formulaire', () => {
  it('« Nouvel utilisateur » et « Actualiser » côte à côte, hors de la règle mobile qui les étire', () => {
    capacite(true)
    const w = monter()
    const actualiser = w.findAll('button').find((b) => b.text().includes('Actualiser'))
    // `src/assets/styles/mobile/_navigation.css` met chaque enfant de `.header-actions` en colonne et à 100 % de large
    // au téléphone (`!important`) : les deux boutons s'empilaient en pleine largeur.
    expect(actualiser.element.parentElement).toBe(bouton(w).element.parentElement)
    expect(actualiser.element.parentElement.classList.contains('header-actions')).toBe(false)
    w.unmount()
  })

  it('au chargement : aucun formulaire ; le bouton est replié', () => {
    capacite(true)
    const w = monter()
    expect(w.find('form.compte-creation').exists()).toBe(false)
    expect(bouton(w).text()).toContain('Nouvel utilisateur')
    expect(bouton(w).attributes('aria-expanded')).toBe('false')
    w.unmount()
  })

  it('ouvrir : le focus va sur « Nom complet » ; « Fermer » replie et rend le focus au bouton', async () => {
    capacite(true)
    const w = monter()
    await bouton(w).trigger('click')
    await flushPromises()
    const form = w.find('form.compte-creation')
    expect(bouton(w).attributes('aria-expanded')).toBe('true')
    expect(bouton(w).attributes('aria-controls')).toBe(form.attributes('id'))
    expect(document.activeElement).toBe(champ(w, 'nom').element)
    await w.find('[data-test="fermer-nouvel-utilisateur"]').trigger('click')
    await flushPromises()
    expect(w.find('form.compte-creation').exists()).toBe(false)
    expect(document.activeElement).toBe(bouton(w).element)
    w.unmount()
  })

  it.each([false, undefined])('école KLASSCI (%s) : ni bouton ni formulaire', (v) => {
    capacite(v)
    const w = monter()
    expect(bouton(w).exists()).toBe(false)
    expect(w.find('form.compte-creation').exists()).toBe(false)
    w.unmount()
  })
})

describe('#787 — le formulaire en grille, sans mot de passe', () => {
  it('Nom complet et Adresse e-mail dans une grille de deux colonnes, puis le Rôle', () => {
    const w = mount(CompteCreation)
    const grille = w.findComponent({ name: 'FormGrid' })
    expect(grille.props('colonnes')).toBe(2)
    expect(grille.findAll('[data-champ]').map((c) => c.attributes('data-champ'))).toEqual(['nom', 'courriel', 'role'])
  })

  it('#788 : AUCUN champ mot de passe (le compte est activé par un lien)', () => {
    const w = mount(CompteCreation)
    expect(w.find('input[type="password"]').exists()).toBe(false)
    expect(w.text()).toContain('choisir elle-même son mot de passe')
  })

  it.each(Object.entries(AIDES))('rôle %s : son aide, reliée au choix du rôle', async (role, aide) => {
    const w = mount(CompteCreation, { attachTo: document.body })
    await champ(w, 'role').setValue(role)
    expect(decrit(w, 'role')).toContain(aide)
    w.unmount()
  })
})

describe('#787 — après la création', () => {
  async function creer(role, courriel) {
    capacite(true)
    s.creerCompte.mockResolvedValue({ data: { id: 50, name: 'Nina Neuve', email: courriel, role, activation_envoyee_a: courriel } })
    const w = monter()
    await bouton(w).trigger('click')
    await champ(w, 'nom').setValue('Nina Neuve')
    await champ(w, 'courriel').setValue(courriel)
    await champ(w, 'role').setValue(role)
    await w.find('form.compte-creation').trigger('submit')
    await flushPromises()
    return w
  }

  it('l’annonce dans le panneau dit la mise en évidence ; la ligne du même courriel est en évidence', async () => {
    s.lignes.value = [...LIGNES, { _uid: 'e2', name: 'Nina Neuve', email: 'Nina@E.com', role: 'enseignant', activation_en_attente: true }]
    const w = await creer('enseignant', 'nina@e.com')
    expect(w.find('form.compte-creation [role="status"]').text()).toContain('Il est mis en évidence dans la liste.')
    const rangees = w.findAll('tr.user-row')
    expect(rangees.filter((r) => r.classes('ligne-en-evidence')).map((r) => r.text())).toHaveLength(1)
    expect(rangees.find((r) => r.classes('ligne-en-evidence')).text()).toContain('Nina Neuve')
    expect(s.loadAllUsers).toHaveBeenCalledWith(true)
    expect(w.find('form.compte-creation').exists()).toBe(true)
    w.unmount()
  })

  // #869 (ENS03) : la suite d'un enseignant créé — l'état de l'invitation, celui des affectations, puis « Affecter des
  // matières et des classes » (la fenêtre des affectations, sur la page des enseignants) ou « Plus tard ».
  it('un enseignant : l’invitation et les affectations, chacune son état, puis les deux choix', async () => {
    const w = await creer('enseignant', 'nina@e.com')
    const suite = w.find('[data-test="suite-enseignant"]')
    expect(suite.find('[data-test="etat-invitation"]').text()).toBe('Invitation : envoyée à nina@e.com, en attente d’activation.')
    expect(suite.find('[data-test="etat-affectations"]').text()).toBe('Affectations : aucune matière ni classe pour l’instant.')
    expect(suite.find('[data-test="affecter-maintenant"]').text()).toBe('Affecter des matières et des classes')
    expect(suite.find('[data-test="plus-tard"]').text()).toBe('Plus tard')
    w.unmount()
  })

  it('« Affecter des matières et des classes » ouvre la page des enseignants sur ce compte', async () => {
    const w = await creer('enseignant', 'nina@e.com')
    await w.find('[data-test="affecter-maintenant"]').trigger('click')
    expect(s.push).toHaveBeenCalledWith({ path: '/admin/enseignants', query: { affecter: '50' } })
    w.unmount()
  })

  it('« Plus tard » replie le panneau et rend le focus au bouton', async () => {
    const w = await creer('enseignant', 'nina@e.com')
    await w.find('[data-test="plus-tard"]').trigger('click')
    await flushPromises()
    expect(w.find('form.compte-creation').exists()).toBe(false)
    expect(document.activeElement).toBe(bouton(w).element)
    expect(s.push).not.toHaveBeenCalled()
    w.unmount()
  })

  it('une école qui ne tient pas son catalogue : l’état, sans « Affecter »', async () => {
    capacite(true, false)
    s.creerCompte.mockResolvedValue({ data: { id: 50, name: 'Nina Neuve', email: 'nina@e.com', role: 'enseignant', activation_envoyee_a: 'nina@e.com' } })
    const w = monter()
    await bouton(w).trigger('click')
    await champ(w, 'nom').setValue('Nina Neuve')
    await champ(w, 'courriel').setValue('nina@e.com')
    await champ(w, 'role').setValue('enseignant')
    await w.find('form.compte-creation').trigger('submit')
    await flushPromises()
    expect(w.find('[data-test="etat-invitation"]').exists()).toBe(true)
    expect(w.find('[data-test="affecter-maintenant"]').exists()).toBe(false)
    w.unmount()
  })

  it('un apprenant : pas de suite d’enseignant', async () => {
    const w = await creer('etudiant', 'eli@e.com')
    expect(w.find('[data-test="suite-enseignant"]').exists()).toBe(false)
    w.unmount()
  })
})

describe('#787 — des compteurs justes et expliqués', () => {
  it('la vue passe le Total des comptes (nombre de lignes) et l’Encadrement', () => {
    capacite(true)
    const w = monter()
    const cartes = w.findComponent(UsersStatsCards)
    expect(cartes.props('total')).toBe(2)
    expect(cartes.props('encadrement')).toBe(1)
    w.unmount()
  })

  it('cinq cartes, dont Encadrement ; une phrase dit ce que compte chacune', () => {
    const w = mount(UsersStatsCards, { props: { total: 4, etudiants: 1, enseignants: 1, encadrement: 1, classes: 1 } })
    expect(w.findAll('.stat-label').map((n) => n.text())).toEqual(['Comptes', 'Inscrits en classe', 'Enseignants', 'Encadrement', 'Classes'])
    expect(w.find('[data-test="explication-compteurs"]').text()).toBe(
      'Comptes : toutes les lignes de la liste (élèves, enseignants, encadrement). Inscrits en classe : les places '
      + 'occupées dans les classes. Encadrement : administrateurs et coordinateurs.',
    )
  })
})

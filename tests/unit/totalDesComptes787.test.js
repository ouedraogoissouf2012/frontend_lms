/**
 * #787 (remarque n° 9) — « 0 Total Utilisateurs » alors que l'école a son compte administrateur.
 *
 * Cause mesurée : le total valait étudiants inscrits + enseignants ; l'encadrement (admins, coordinateurs), pourtant
 * affiché dans la liste, n'y entrait pas, ni l'élève sans classe d'une école autonome. Décision (ARRÊT 1 validé) : le
 * Total est LE NOMBRE DE LIGNES de la liste, sans filtre, donné seulement quand chaque source de la liste a répondu
 * (sinon « — », jamais un nombre partiel). Le chiffre et la liste concordent.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { exempleMesure } from '../fixtures/klassci/formesMesurees'

const auth = { peutInscrireLocalement: true }
const impl = {}
const listComptesLocaux = vi.fn()

vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('@/services/cache', () => ({ readCache: () => null, writeCache: () => {}, invalidateEntity: () => {} }))
vi.mock('@/services/klassci', () => ({ default: { getClasses: () => impl.getClasses() } }))
vi.mock('@/services/lmsClasses', () => ({
  lmsClassesService: { getClasseDetails: (id) => impl.roster(id).then((etudiants) => ({ success: true, data: { etudiants } })) },
}))
vi.mock('@/services/lmsTeachers', () => ({
  lmsTeachersService: { getEnseignants: () => impl.enseignants().then((data) => ({ success: true, data })) },
}))
vi.mock('@/services/adminUsers', () => ({
  listAdministrationUsers: () => impl.administration(),
  listComptesLocaux: (...a) => listComptesLocaux(...a),
}))

import { useAdminUsers } from '@/composables/useAdminUsers'

async function setup() {
  let api
  mount(defineComponent({ setup() { api = useAdminUsers(); return () => null } }))
  await flushPromises()
  await flushPromises()
  return api
}

const ADMIN = { id: 1, name: 'Ada Admin', email: 'ada@e.com', role: 'admin' }
// Une classe de `GET /classes` à la forme MESURÉE (formes-mesurees.json) ; seules les valeurs utiles sont posées.
const CLASSE_6E_A = { ...exempleMesure('GET /classes', '$.data[]'), id: 1, name: '6e A', places_occupees: 1 }

beforeEach(() => {
  auth.peutInscrireLocalement = true
  listComptesLocaux.mockReset()
  impl.getClasses = () => Promise.resolve([CLASSE_6E_A])
  impl.roster = () => Promise.resolve([{ id: 100, name: 'Aline Inscrite', email: 'aline@e.com' }])
  impl.enseignants = () => Promise.resolve([{ id: 10, nom: 'Zoé Prof', email: 'zoe@e.com' }])
  impl.administration = () => Promise.resolve({ items: [ADMIN], counts: null })
  listComptesLocaux.mockImplementation(async ({ role }) => (role === 'etudiant'
    ? [
      { id: 100, name: 'Aline Inscrite', email: 'aline@e.com', role: 'etudiant', activation_en_attente: false },
      { id: 101, name: 'Bruno Sans Classe', email: 'bruno@e.com', role: 'etudiant', activation_en_attente: true },
    ]
    : [{ id: 10, name: 'Zoé Prof', email: 'zoe@e.com', role: 'enseignant', activation_en_attente: true }]))
})

describe('#787 — le Total est le nombre de lignes de la liste', () => {
  it('une école neuve, son seul administrateur : Total 1 (plus jamais « 0 »), Encadrement 1', async () => {
    impl.getClasses = () => Promise.resolve([])
    impl.enseignants = () => Promise.resolve([])
    listComptesLocaux.mockResolvedValue([])
    const u = await setup()
    expect(u.filteredUsers.value).toHaveLength(1)
    expect(u.totalComptes.value).toBe(1)
    expect(u.counts.value.encadrement).toBe(1)
  })

  it('école autonome : l’élève sans classe, l’inscrit, l’enseignant et l’admin, Total == lignes == 4', async () => {
    const u = await setup()
    expect(u.filteredUsers.value).toHaveLength(4)
    expect(u.totalComptes.value).toBe(u.filteredUsers.value.length)
  })

  it('le Total ne suit pas les filtres : il compte la liste entière', async () => {
    const u = await setup()
    u.filterRole.value = 'admin'
    await flushPromises()
    expect(u.filteredUsers.value).toHaveLength(1)
    expect(u.totalComptes.value).toBe(4)
  })

  it('l’encadrement en échec : Total « — » (null) et Encadrement « — », jamais un nombre partiel', async () => {
    impl.administration = () => Promise.reject(new Error('500'))
    const u = await setup()
    expect(u.totalComptes.value).toBeNull()
    expect(u.counts.value.encadrement).toBeNull()
  })

  it('une classe dont la liste n’a pas pu être lue : Total « — »', async () => {
    impl.getClasses = () => Promise.resolve([{ id: 1, name: '6e A' }, { id: 2, name: '6e B' }])
    impl.roster = (id) => (id === 2 ? Promise.reject(new Error('500')) : Promise.resolve([]))
    const u = await setup()
    expect(u.totalComptes.value).toBeNull()
  })

  it('les enseignants en échec : Total « — »', async () => {
    impl.enseignants = () => Promise.reject(new Error('500'))
    const u = await setup()
    expect(u.totalComptes.value).toBeNull()
  })

  it('école autonome, les élèves sans classe en échec : Total « — »', async () => {
    listComptesLocaux.mockImplementation(async ({ role }) => {
      if (role === 'etudiant') throw new Error('500')
      return []
    })
    const u = await setup()
    expect(u.totalComptes.value).toBeNull()
  })
})

describe('#787 — le filtre Statut', () => {
  it('Actif, En attente d’activation ; un statut non mesuré n’est retenu par aucun des deux', async () => {
    const u = await setup()
    const emails = () => u.filteredUsers.value.map((x) => x.email).sort()
    u.filterStatut.value = 'actif'
    await flushPromises()
    expect(emails()).toEqual(['aline@e.com'])
    u.filterStatut.value = 'en_attente'
    await flushPromises()
    expect(emails()).toEqual(['bruno@e.com', 'zoe@e.com'])
    u.filterStatut.value = 'all'
    await flushPromises()
    expect(emails()).toEqual(['aline@e.com', 'ada@e.com', 'bruno@e.com', 'zoe@e.com'].sort())
  })
})

describe('#787 — le compte créé est montré : la liste va à sa page', () => {
  it('au-delà de 25 lignes, allerAuCourriel ouvre la page qui le porte', async () => {
    impl.enseignants = () => Promise.resolve(Array.from({ length: 30 }, (_, i) => ({
      id: 200 + i, nom: `Prof ${String(i).padStart(2, '0')}`, email: `prof${String(i).padStart(2, '0')}@e.com`,
    })))
    const u = await setup()
    const dernier = u.filteredUsers.value.at(-1).email
    u.allerAuCourriel(dernier.toLowerCase())
    expect(u.currentPage.value).toBe(2)
    expect(u.paginatedUsers.value.map((x) => x.email)).toContain(dernier)
  })
})

/**
 * Test du composable useAdminVisio (#G1 ≤300) : dérivation des visioconférences depuis
 * les séances (filtre visio_enabled), stats, statut temporel, filtres (statut/recherche)
 * et formats. Service KLASSCI + cache mockés.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const getSeances = vi.fn()

vi.mock('@/services/cache', () => ({ readCache: () => null, writeCache: () => {} }))
vi.mock('@/services/klassci', () => ({
  klassciService: { getSeances: (...a) => getSeances(...a) },
}))

import { useAdminVisio } from '@/composables/useAdminVisio'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

// Dates relatives à "maintenant" pour piloter le statut temporel.
const now = Date.now()
const iso = (ms) => new Date(now + ms).toISOString()

function makeSeances() {
  return [
    {
      id: 1, visio_enabled: true,
      matiere: { nom: 'Maths' }, classe: { name: '6e A' },
      enseignant: { nom: 'Dupont', prenom: 'Jean' },
      date_debut: iso(-3600 * 1000), date_fin: iso(3600 * 1000), // en cours
      room_name: 'room-1', participants_count: 5,
    },
    {
      id: 2, visio_enabled: true,
      matiere: { nom: 'Histoire' }, classe: { name: '5e B' },
      enseignant: { nom: 'Martin', prenom: 'Alice' },
      date_debut: iso(7200 * 1000), date_fin: iso(10800 * 1000), // planifiée
      room_name: 'room-2', participants_count: 0,
    },
    {
      id: 3, visio_enabled: true,
      matiere: { nom: 'Physique' }, classe: { name: '4e C' },
      enseignant: { nom: 'Bernard', prenom: 'Bob' },
      date_debut: iso(-10800 * 1000), date_fin: iso(-7200 * 1000), // terminée
      room_name: 'room-3', participants_count: 3,
    },
    { id: 4, visio_enabled: false, matiere: { nom: 'Exclu' } }, // ignorée
  ]
}

async function setup() {
  let api
  const Comp = defineComponent({ setup() { api = useAdminVisio(); return () => null } })
  mount(Comp)
  await flushPromises()
  return api
}

describe('useAdminVisio (#G1)', () => {
  beforeEach(() => {
    // #327 — Le domaine visio n'a plus de defaut : `getJitsiDomain` leve sans
    // lui. Ces tests portent sur le FILTRAGE et les STATS, pas sur la
    // configuration de deploiement ; on la pose donc explicitement.
    //
    // Ne PAS compter sur un `.env` local : il est gitignore, la CI ne l'aura
    // jamais. Un test vert grace a un fichier absent du depot est un faux vert.
    vi.stubEnv('VITE_JITSI_DOMAIN', 'visio.klassci.com')

    getSeances.mockReset()
    getSeances.mockResolvedValue({ success: true, data: makeSeances() })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  // #871 (VIS01) : les bornes lues par le serveur, telles quelles ; « Détails » n'est plus une fonction vide.
  it('expose les bornes de `meta` ; sans `meta`, rien ; aucun « Détails » inerte', async () => {
    getSeances.mockResolvedValue({ success: true, data: makeSeances(), meta: { date_debut: '2026-12-25', date_fin: '2027-01-01' } })
    const v = await setup()
    expect(v.bornes.value).toEqual({ date_debut: '2026-12-25', date_fin: '2027-01-01' })
    expect(v.viewVisioDetails).toBeUndefined()
    getSeances.mockResolvedValue({ success: true, data: makeSeances() })
    expect((await setup()).bornes.value).toBe(null)
  })

  it('ne garde que les séances visio_enabled et calcule les stats par statut', async () => {
    const v = await setup()
    expect(v.loading.value).toBe(false)
    expect(v.visioconferences.value).toHaveLength(3)
    expect(v.stats.value).toEqual({ active: 1, scheduled: 1, completed: 1, total: 3 })
  })

  it('mappe matière/classe/enseignant et le statut temporel', async () => {
    const v = await setup()
    const active = v.visioconferences.value.find(x => x.id === 1)
    expect(active.matiere).toBe('Maths')
    expect(active.classe).toBe('6e A')
    expect(active.enseignant).toBe('Dupont Jean')
    expect(active.status).toBe('active')
  })

  it('filtre par statut', async () => {
    const v = await setup()
    v.filters.value.status = 'scheduled'
    expect(v.filteredVisioconferences.value).toHaveLength(1)
    expect(v.filteredVisioconferences.value[0].matiere).toBe('Histoire')
  })

  it('filtre par recherche (matière/classe/enseignant)', async () => {
    const v = await setup()
    v.filters.value.search = 'bernard'
    expect(v.filteredVisioconferences.value).toHaveLength(1)
    expect(v.filteredVisioconferences.value[0].matiere).toBe('Physique')
  })

  it('getStatusLabel traduit les statuts connus et inconnus', async () => {
    const v = await setup()
    expect(v.getStatusLabel('active')).toBe('En cours')
    expect(v.getStatusLabel('scheduled')).toBe('Planifiée')
    expect(v.getStatusLabel('completed')).toBe('Terminée')
    expect(v.getStatusLabel('???')).toBe('Inconnu')
  })

  it('formatDate/formatTime disent « non fixée » sans date (#855)', async () => {
    const v = await setup()
    expect(v.formatDate(null)).toBe('Date non fixée')
    expect(v.formatTime(null)).toBe('Heure non fixée')
  })

  it('normalise les variantes de room (l’entrée en salle : #310, visioAdminJeton.test.js)', async () => {
    getSeances.mockResolvedValue({
      success: true,
      data: [{
        id: 10,
        visio_enabled: true,
        matiere: { nom: 'SVT' },
        classe: { name: '3e A' },
        enseignant: { nom: 'Diallo', prenom: 'Awa' },
        date_debut: iso(-3600 * 1000),
        date_fin: iso(3600 * 1000),
        visio: { room_id: 'nested-room' },
      }]
    })

    const v = await setup()
    const visio = v.visioconferences.value[0]

    expect(visio.room_id).toBe('nested-room')
  })

  // Test inversé : il exigeait que le texte du serveur (« Boom ») s'affiche tel quel.
  // L'écran dit désormais le message du catalogue, jamais le texte du serveur (D0).
  it('expose le message du catalogue quand le service échoue, pas le texte du serveur', async () => {
    getSeances.mockResolvedValue({ success: false, message: 'Boom' })
    const v = await setup()
    expect(v.error.value).toBe(ERROR_MESSAGES.unknown)
    expect(v.error.value).not.toContain('Boom')
    expect(v.loading.value).toBe(false)
  })
})

// Lecture honnête (spec 3d à 25728cf8). Le statut se lit d'abord sur visio_active et visio_status ;
// une fin ESTIMÉE (heure_fin_estimee) n'affirme jamais « Terminée ». Le nombre de participants est
// dans visio_participants_count ou visio.participants_count (défaut déjà présent : il n'était jamais lu).
describe('useAdminVisio — statut et participants, école créée depuis le LMS', () => {
  const seance = (o) => ({ id: 50, visio_enabled: true, matiere: { nom: 'M' }, classe: { name: 'C' }, enseignant: { nom: 'E' }, ...o })

  it('participants : la clé de la projection est lue ; absente → null (jamais 0 inventé)', async () => {
    getSeances.mockResolvedValue({ success: true, data: [
      seance({ id: 51, visio_participants_count: 4 }),
      seance({ id: 52, visio: { participants_count: 2 } }),
      seance({ id: 53 }),
    ] })
    const v = await setup()
    const par = Object.fromEntries(v.visioconferences.value.map((x) => [x.id, x.participants_count]))
    expect(par).toEqual({ 51: 4, 52: 2, 53: null })
  })

  it('statut : visio active → en cours, même après la fin estimée ; terminée → terminée', async () => {
    getSeances.mockResolvedValue({ success: true, data: [
      seance({ id: 61, visio_active: true, heure_fin_estimee: true, date_debut: iso(-3 * 3600e3), date_fin: iso(-3600e3) }),
      seance({ id: 62, visio_status: 'terminee', date_debut: iso(-3 * 3600e3), date_fin: iso(-3600e3) }),
    ] })
    const v = await setup()
    const st = Object.fromEntries(v.visioconferences.value.map((x) => [x.id, x.status]))
    expect(st).toEqual({ 61: 'active', 62: 'completed' })
  })

  it('fin ESTIMÉE passée, visio jamais confirmée : jamais « Terminée » affirmé', async () => {
    getSeances.mockResolvedValue({ success: true, data: [
      seance({ id: 71, heure_fin_estimee: true, date_debut: iso(-3 * 3600e3), date_fin: iso(-3600e3) }),
    ] })
    const v = await setup()
    const [visio] = v.visioconferences.value
    expect(visio.status).not.toBe('completed')
    expect(v.getStatusLabel(visio.status)).not.toBe('Terminée')
  })
})


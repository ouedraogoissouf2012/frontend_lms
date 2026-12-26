/**
 * Test du composable useAdminSeances (#G1 ≤300) : chargement des séances avec
 * cache, gestion d'erreur, chargement enseignants/classes, refreshData et actions.
 * Services KLASSCI + cache mockés (calqué sur useAdminUsers.test.js).
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const getSeances = vi.fn()
const getTeachers = vi.fn()
const getClasses = vi.fn()

const { writeCacheSpy } = vi.hoisted(() => ({ writeCacheSpy: vi.fn() }))
vi.mock('@/services/cache', () => ({
  readCache: () => null,
  readCacheStale: () => ({ data: null }),
  writeCache: (...a) => writeCacheSpy(...a),
}))
vi.mock('@/services/klassci', () => ({
  klassciService: {
    getSeances: (...a) => getSeances(...a),
    getTeachers: (...a) => getTeachers(...a),
    getClasses: (...a) => getClasses(...a),
  },
}))

import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { useAdminSeances } from '@/composables/useAdminSeances'

async function setup() {
  let api
  const Comp = defineComponent({ setup() { api = useAdminSeances(); return () => null } })
  mount(Comp)
  await flushPromises()
  return api
}

beforeEach(() => {
  vi.clearAllMocks()
  getSeances.mockResolvedValue({ success: true, data: [{ id: 1 }, { id: 2 }] })
  getTeachers.mockResolvedValue([{ id: 10, nom: 'Zoé', prenom: 'P' }])
  getClasses.mockResolvedValue([{ id: 5, name: '6e A' }])
})

describe('useAdminSeances (#G1)', () => {
  it('charge les séances, enseignants et classes au montage', async () => {
    const s = await setup()
    expect(s.seances.value).toHaveLength(2)
    expect(s.teachers.value).toHaveLength(1)
    expect(s.classes.value).toHaveLength(1)
    expect(s.loading.value).toBe(false)
    expect(s.error.value).toBe(null)
  })

  it('expose les filtres avec leurs valeurs par défaut', async () => {
    const s = await setup()
    expect(s.filters.value).toEqual({ days: '30', teacher_id: '', classe_id: '', status: '', type: '' })
  })

  it('ne charge les séances qu\'UNE fois au montage (pas de double fetch)', async () => {
    // Régression : useCachedResource charge déjà au setup (immediate) ; un load()
    // supplémentaire dans onMounted déclenchait un second appel réseau inutile.
    await setup()
    expect(getSeances).toHaveBeenCalledTimes(1)
  })

  it('renseigne error quand la réponse échoue : le repli du front, jamais le texte du serveur (D0)', async () => {
    getSeances.mockResolvedValue({ success: false, message: 'Boom' })
    const s = await setup()
    expect(s.error.value).toBe('Impossible de charger les séances')
    expect(s.loading.value).toBe(false)
  })

  it('renseigne error quand le service rejette : jamais le message technique de l’erreur', async () => {
    getSeances.mockRejectedValue(new Error('Réseau'))
    const s = await setup()
    expect(s.error.value).toBe('Impossible de charger les séances')
  })

  it('refreshData relance les trois chargements', async () => {
    const s = await setup()
    vi.clearAllMocks()
    getSeances.mockResolvedValue({ success: true, data: [] })
    getTeachers.mockResolvedValue([])
    getClasses.mockResolvedValue([])
    s.refreshData()
    await flushPromises()
    expect(getSeances).toHaveBeenCalledTimes(1)
    expect(getTeachers).toHaveBeenCalledTimes(1)
    expect(getClasses).toHaveBeenCalledTimes(1)
  })

  // #871 : « Détails » est un lien de la carte ; plus de fonction vide exposée.
  it('enableVisio est exposée et sûre à appeler ; aucun « Détails » inerte', async () => {
    const s = await setup()
    expect(s.viewSeanceDetails).toBeUndefined()
    expect(() => s.enableVisio({ id: 1 })).not.toThrow()
  })

  // #871 (SEA03) : les bornes lues par le serveur, telles quelles, pour les dire sous le filtre des dates.
  it('expose les bornes de `meta` ; sans `meta`, rien', async () => {
    getSeances.mockResolvedValue({ success: true, data: [], meta: { date_debut: '2026-12-25', date_fin: '2027-01-24', total_seances: 0 } })
    expect((await setup()).bornes.value).toEqual({ date_debut: '2026-12-25', date_fin: '2027-01-24' })
    getSeances.mockResolvedValue({ success: true, data: [] })
    expect((await setup()).bornes.value).toBe(null)
  })

  // #315 — clé de cache scopée par `days` (correction du service croisé 30↔7)
  it('scope la clé de cache par `days` (admin_seances_d30 par défaut)', async () => {
    await setup() // days='30', aucun filtre enseignant/classe → cacheable
    expect(writeCacheSpy).toHaveBeenCalledWith(
      'admin_seances_d30',
      expect.arrayContaining([{ id: 1 }, { id: 2 }]),
    )
  })

  it('changer `days` écrit sous une clé DISTINCTE (pas de collision 30↔7)', async () => {
    const s = await setup()
    writeCacheSpy.mockClear()
    s.filters.value.days = '7'
    await s.loadSeances()
    await flushPromises()
    expect(writeCacheSpy).toHaveBeenCalledWith('admin_seances_d7', expect.any(Array))
    expect(writeCacheSpy).not.toHaveBeenCalledWith('admin_seances_d30', expect.any(Array))
  })

  it('refus avec un `reason` connu : le catalogue (revue de #506)', async () => {
    getSeances.mockResolvedValue({ success: false, message: 'Boom', reason: 'no_institution' })
    const s = await setup()
    expect(s.error.value).toBe(ERROR_MESSAGES.noInstitution)
  })

  it('erreur portant déjà le message de l’intercepteur : il est gardé, pas écrasé par le repli', async () => {
    getSeances.mockRejectedValue(Object.assign(new Error('HTTP 403'), { userMessage: 'Message de l’intercepteur' }))
    const s = await setup()
    expect(s.error.value).toBe('Message de l’intercepteur')
  })
})

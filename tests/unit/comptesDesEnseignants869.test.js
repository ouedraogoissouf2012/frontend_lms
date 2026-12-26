/**
 * #869 (recette du 22/12, ENS07) — « Distinguer compte activé et enseignant affecté ». Dans une école créée depuis le
 * LMS, la ligne d'un enseignant porte son id LOCAL : son statut d'activation est lu sur les comptes de l'école
 * (`GET /admin/users?role=enseignant`, #788) et compté à part (`comptesActives`) ; « Affectés » compte ceux qui ont
 * une matière ou une classe. Un statut non lu reste non mesuré : aucun compte inventé.
 */
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ getLmsEnseignants: vi.fn(), getEnseignants: vi.fn(), comptes: vi.fn() }))
vi.mock('@/services/cache', () => ({
  readCache: () => null, readCacheStale: () => ({ data: null }), writeCache: vi.fn(), clearCache: vi.fn(), invalidateEntity: vi.fn(),
}))
vi.mock('@/services/klassci', () => ({ default: { getLmsEnseignants: h.getLmsEnseignants, getEnseignants: h.getEnseignants } }))
vi.mock('@/services/adminUsers', () => ({ listComptesLocaux: (...a) => h.comptes(...a) }))

import { useAdminEnseignants } from '@/composables/useAdminEnseignants'

async function charger() {
  let api
  mount(defineComponent({ setup() { api = useAdminEnseignants(); return () => null } }))
  await flushPromises()
  return api
}
const LIGNES = [
  { id: 5, nom: 'Aminata', matieres: [{ id: 1, classes: [{ id: 10 }] }] },
  { id: 6, nom: 'Paul', matieres: [] },
]

beforeEach(() => {
  h.getLmsEnseignants.mockReset().mockResolvedValue({ success: true, data: LIGNES, meta: { source: 'lms_local' } })
  h.getEnseignants.mockReset().mockResolvedValue([])
  h.comptes.mockReset().mockResolvedValue([{ id: 5, activation_en_attente: true }, { id: 6, activation_en_attente: false }])
})

describe('#869 — ENS07 : le compte activé n’est pas l’enseignant affecté', () => {
  it('école locale : chaque ligne reçoit son statut, lu par son id local', async () => {
    const e = await charger()
    expect(h.comptes).toHaveBeenCalledWith({ role: 'enseignant' })
    expect(e.enseignants.value.map((x) => [x.id, x.activation_en_attente])).toEqual([[5, true], [6, false]])
  })

  it('Aminata affectée mais en attente, Paul activé sans affectation : 1 affecté, 1 compte activé', async () => {
    const e = await charger()
    expect(e.enseignantsAffectes.value).toBe(1)
    expect(e.comptesActives.value).toBe(1)
  })

  it('avant l’activation : 0 compte activé ; après, 1 (le compteur suit le compte, pas l’affectation)', async () => {
    h.comptes.mockResolvedValue([{ id: 5, activation_en_attente: true }, { id: 6, activation_en_attente: true }])
    expect((await charger()).comptesActives.value).toBe(0)
    h.comptes.mockResolvedValue([{ id: 5, activation_en_attente: false }, { id: 6, activation_en_attente: true }])
    expect((await charger()).comptesActives.value).toBe(1)
  })

  it('la lecture des comptes en échec : statuts et compteur non mesurés, la liste reste', async () => {
    h.comptes.mockRejectedValue(new Error('429'))
    const e = await charger()
    expect(e.enseignants.value).toHaveLength(2)
    expect(e.enseignants.value.every((x) => x.activation_en_attente === null)).toBe(true)
    expect(e.comptesActives.value).toBe(null)
  })

  it('un compte absent de la lecture : non mesuré, et le compteur avec lui', async () => {
    h.comptes.mockResolvedValue([{ id: 5, activation_en_attente: false }])
    const e = await charger()
    expect(e.enseignants.value.find((x) => x.id === 6).activation_en_attente).toBe(null)
    expect(e.comptesActives.value).toBe(null)
  })

  it('école KLASSCI : aucun id local, aucune lecture des comptes', async () => {
    h.getLmsEnseignants.mockResolvedValue({ success: true, data: LIGNES, meta: { source: 'klassci' } })
    const e = await charger()
    expect(h.comptes).not.toHaveBeenCalled()
    expect(e.comptesActives.value).toBe(null)
  })
})

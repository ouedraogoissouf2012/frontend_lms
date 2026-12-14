/**
 * SeanceCreateAction — le bouton « Nouvelle séance » et son dialogue, uniques, montés sur les trois
 * écrans de séances (enseignant, coordinateur, gestion). Caché sans catalogue local (D3). Le
 * dialogue DIT où se pilote la visio : sur la carte de la séance, une fois créée (#580 ; D6 levé par le back).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({ createSeance: vi.fn(), fetchTeacherMatieres: vi.fn() }))
vi.mock('@/services/lmsSeances', () => ({ lmsSeancesService: { createSeance: (...a) => m.createSeance(...a) } }))
vi.mock('@/services/teacherReferentials', () => ({ fetchTeacherMatieres: (...a) => m.fetchTeacherMatieres(...a) }))
vi.mock('@/services/cache', () => ({ clearCache: vi.fn(), clearCacheByPrefix: vi.fn() }))
// #794 : l'étape « Séance créée » lit le rôle et la salle ; ses actions sont testées dans seanceCreeeSuite794.test.js.
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { role: 'enseignant' } }) }))
vi.mock('@/stores/visio', () => ({ useVisioStore: () => ({ joinVisio: vi.fn() }) }))

import SeanceCreateAction from '@/components/seances/SeanceCreateAction.vue'

const LOCAL = [{ id: 5, nom: 'Maths', source: 'lms_local', classes: [{ id: 11, nom: '6e A' }] }]
const monter = (props = {}) => mount(SeanceCreateAction, { props, global: { stubs: { teleport: true } } })

beforeEach(() => {
  m.createSeance.mockReset()
  m.fetchTeacherMatieres.mockReset()
})

describe('SeanceCreateAction', () => {
  it('catalogue KLASSCI : aucun bouton', async () => {
    const w = monter({ matieres: [{ id: 1, nom: 'Maths', classes: [] }] })
    await flushPromises()
    expect(w.text()).not.toContain('Nouvelle séance')
  })

  it('sans liste fournie : charge le catalogue, et le bouton paraît s’il est local', async () => {
    m.fetchTeacherMatieres.mockResolvedValue(LOCAL)
    const w = monter()
    await flushPromises()
    expect(m.fetchTeacherMatieres).toHaveBeenCalledTimes(1)
    expect(w.find('button.btn-create').exists()).toBe(true)
  })

  // #794 : la suite s'enchaîne dans la fenêtre (seanceCreeeSuite794.test.js) ; « created » part au retour à la liste.
  it('une création réussie passe à l’étape « Séance créée » ; la fermer émet « created »', async () => {
    m.createSeance.mockResolvedValue({ id: 42 })
    const w = monter({ matieres: LOCAL })
    await flushPromises()
    await w.find('button.btn-create').trigger('click')
    await w.find('select[name="matiere"]').setValue('5')
    await w.find('select[name="classe"]').setValue('11')
    await w.find('input[name="titre"]').setValue('Révision')
    await w.find('input[name="debut"]').setValue('2026-11-13T08:30')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(m.createSeance).toHaveBeenCalledTimes(1)
    expect(w.find('[data-test="seance-creee-suite"]').exists()).toBe(true)
    await w.find('button.modal-close-btn').trigger('click')
    expect(w.emitted('created')?.[0]).toEqual([{ id: 42 }])
  })
})

describe('montée sur les trois écrans de séances', () => {
  for (const vue of ['src/views/TeacherSeances.vue', 'src/views/coordinateur/SeanceManagement.vue', 'src/views/admin/AdminSeances.vue']) {
    it(vue, () => {
      const source = readFileSync(resolve(process.cwd(), vue), 'utf-8')
      expect(source).toMatch(/<SeanceCreateAction[\s\S]*?@created=/)
    })
  }
})

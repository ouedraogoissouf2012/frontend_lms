/**
 * #913 (F3) — le lien direct vers un chapitre (`/student/lessons/:id?chapitre=<id>`), que la fiche de classe donne à
 * « Voir l'enregistrement ». La leçon s'ouvre sur CE chapitre, et l'ouverture écrite à l'affichage (#913 D1) ne vise
 * que lui : le premier chapitre n'est jamais compté comme ouvert au passage.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { indexDuChapitreDemande } from '@/utils/chapitreDemande'

let query = {}
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ params: { id: '5' }, query }),
}))

const getLesson = vi.fn()
const apiGet = vi.fn()
vi.mock('@/services/lesson', () => ({ default: { getLesson: (...a) => getLesson(...a), markComplete: vi.fn(), updateProgress: vi.fn() } }))
vi.mock('@/services/api', () => ({ default: { get: (...a) => apiGet(...a) } }))
vi.mock('@/services/chapterProgress', () => ({ default: { markAsCompleted: vi.fn() } }))
const envoyerTemps = vi.fn(() => true)
vi.mock('@/services/chapterTime', () => ({ envoyerTempsDeChapitre: (...a) => envoyerTemps(...a) }))
vi.mock('@/composables/useToast', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }))

import { useStudentLessonView } from '@/composables/useStudentLessonView'

const CHAPITRES = [{ id: 31, title: 'Introduction', content_type: 'text' }, { id: 34, title: 'Enregistrement', content_type: 'video' }]
const montes = []
async function ouvrir(demande) {
  query = demande === undefined ? {} : { chapitre: demande }
  let vue
  montes.push(mount(defineComponent({ setup() { vue = useStudentLessonView(); return () => null } })))
  await flushPromises()
  return vue
}

beforeEach(() => {
  getLesson.mockReset(); apiGet.mockReset(); envoyerTemps.mockClear()
  getLesson.mockResolvedValue({ success: true, data: { id: 5, title: 'Leçon' } })
  apiGet.mockImplementation(async (url) => (url === '/lessons/5/chapters' ? { success: true, data: CHAPITRES } : { success: true, data: null }))
})
afterEach(() => { while (montes.length) montes.pop().unmount() })

describe('#913 — ?chapitre= ouvre la leçon sur ce chapitre', () => {
  it('le chapitre demandé est affiché, et SEULE son ouverture s’écrit', async () => {
    const vue = await ouvrir('34')
    expect(vue.activeChapter.value.id).toBe(34)
    expect(envoyerTemps.mock.calls.map(([id]) => id)).toEqual([34])
  })

  it('sans demande, ou un chapitre d’une autre leçon : le premier, comme avant', async () => {
    const sans = await ouvrir(undefined)
    expect(sans.activeChapter.value.id).toBe(31)
    const autre = await ouvrir('999')
    expect(autre.activeChapter.value.id).toBe(31)
  })
})

describe('#913 — l’index du chapitre demandé (pur)', () => {
  it('un id entier positif présent dans la leçon ; tout le reste rend 0', () => {
    expect(indexDuChapitreDemande(CHAPITRES, '34')).toBe(1)
    expect(indexDuChapitreDemande(CHAPITRES, '31')).toBe(0)
    expect(indexDuChapitreDemande(CHAPITRES, '999')).toBe(0)
    expect(indexDuChapitreDemande(CHAPITRES, '34abc')).toBe(0)
    expect(indexDuChapitreDemande(CHAPITRES, '-34')).toBe(0)
    expect(indexDuChapitreDemande(CHAPITRES, ['34'])).toBe(0)
    expect(indexDuChapitreDemande(CHAPITRES, undefined)).toBe(0)
    expect(indexDuChapitreDemande([], '34')).toBe(0)
  })
})

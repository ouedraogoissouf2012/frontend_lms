/**
 * Test du composable useStudentLessonView (#H4 ≤300) : chargement (leçon+chapitres+
 * progression+quiz), progression globale et navigation chapitres. Services + router mockés.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, nextTick } from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const push = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push }),
  useRoute: () => ({ params: { id: '5' } })
}))

const getLesson = vi.fn()
const apiGet = vi.fn()
const markAsCompleted = vi.fn()
const toastError = vi.fn()
// Hissés hors de la factory : un vi.fn() créé DANS vi.mock est inassertable (#435).
const updateProgress = vi.fn()
const markComplete = vi.fn()
vi.mock('@/services/lesson', () => ({
  default: {
    getLesson: (...a) => getLesson(...a),
    markComplete: (...a) => markComplete(...a),
    updateProgress: (...a) => updateProgress(...a)
  }
}))
vi.mock('@/services/api', () => ({ default: { get: (...a) => apiGet(...a) } }))
vi.mock('@/services/chapterProgress', () => ({
  default: { markAsCompleted: (...a) => markAsCompleted(...a) }
}))
// #913 (D1) : l'écriture keepalive du temps d'un chapitre, espionnée.
const envoyerTemps = vi.fn(() => true)
vi.mock('@/services/chapterTime', () => ({ envoyerTempsDeChapitre: (...a) => envoyerTemps(...a) }))
vi.mock('@/composables/useToast', () => ({
  toast: { error: (...a) => toastError(...a), success: vi.fn(), warning: vi.fn() }
}))

import { useStudentLessonView } from '@/composables/useStudentLessonView'

// Démontés après chaque test : le passage automatique au chapitre suivant (600 ms après une validation) d'un test
// ne doit pas écrire l'ouverture d'un chapitre pendant le test suivant (#913 D1).
const montes = []
async function setup() {
  let api
  const Comp = defineComponent({ setup() { api = useStudentLessonView(); return () => null } })
  montes.push(mount(Comp))
  await flushPromises()
  return api
}

describe('useStudentLessonView (#H4)', () => {
  beforeEach(() => {
    getLesson.mockReset(); apiGet.mockReset(); push.mockClear()
    markAsCompleted.mockReset(); toastError.mockClear()
    updateProgress.mockReset(); markComplete.mockReset()
    envoyerTemps.mockReset(); envoyerTemps.mockImplementation(() => true)
  })
  afterEach(() => {
    while (montes.length) montes.pop().unmount()
  })

  it('charge leçon + chapitres par id de route', async () => {
    getLesson.mockResolvedValue({ success: true, data: { id: 5, title: 'L' } })
    apiGet.mockResolvedValue({ success: true, data: [{ id: 1, content_type: 'text' }] })
    const c = await setup()
    expect(getLesson).toHaveBeenCalledWith(5)
    expect(apiGet).toHaveBeenCalledWith('/lessons/5/chapters')
    expect(c.chapters.value).toHaveLength(1)
    expect(c.lessonId.value).toBe(5)
  })

  it('overallProgress vaut 0 sans chapitre, et reflète les chapitres terminés', async () => {
    getLesson.mockResolvedValue({ success: true, data: {} })
    apiGet.mockResolvedValue({ success: true, data: [{ id: 1 }, { id: 2 }] })
    const c = await setup()
    expect(c.overallProgress.value).toBe(0)
    c.completedChapters.value = new Set([1])
    expect(c.overallProgress.value).toBe(50)
  })

  it('prev/next bornent l\'index de chapitre actif', async () => {
    getLesson.mockResolvedValue({ success: true, data: {} })
    apiGet.mockResolvedValue({ success: true, data: [{ id: 1 }, { id: 2 }] })
    const c = await setup()
    c.prevChapter()
    expect(c.activeChapterIndex.value).toBe(0)
    c.nextChapter()
    expect(c.activeChapterIndex.value).toBe(1)
    c.nextChapter()
    expect(c.activeChapterIndex.value).toBe(1)
  })

  it('goBack revient à la liste des cours', async () => {
    getLesson.mockResolvedValue({ success: true, data: {} })
    apiGet.mockResolvedValue({ success: true, data: [] })
    const c = await setup()
    c.goBack()
    expect(push).toHaveBeenCalledWith({ name: 'student-courses' })
  })

  it('message spécifique 403 quand la leçon n\'est pas disponible', async () => {
    getLesson.mockRejectedValue({ response: { status: 403 } })
    apiGet.mockResolvedValue({ success: true, data: [] })
    const c = await setup()
    expect(c.error.value).toBe("Cette leçon n'est pas encore disponible")
  })

  // #233 : l'UI ne doit JAMAIS afficher un chapitre « terminé » si le serveur a
  // échoué (progression faussée, désynchronisée au rechargement).
  it('#233 — échec API : ne marque PAS le chapitre complété et informe l\'utilisateur', async () => {
    getLesson.mockResolvedValue({ success: true, data: {} })
    apiGet.mockResolvedValue({ success: true, data: [{ id: 1 }, { id: 2 }] })
    markAsCompleted.mockRejectedValue({ userMessage: 'Réseau indisponible' })
    const c = await setup()

    await c.markChapterComplete()

    expect(c.isChapterCompleted(1)).toBe(false)
    expect(c.completedChapters.value.has(1)).toBe(false)
    expect(toastError).toHaveBeenCalledWith('Réseau indisponible')
  })

  it('#233 — succès API : marque le chapitre complété sans toast d\'erreur', async () => {
    getLesson.mockResolvedValue({ success: true, data: {} })
    apiGet.mockResolvedValue({ success: true, data: [{ id: 1 }, { id: 2 }] })
    markAsCompleted.mockResolvedValue({ success: true })
    const c = await setup()

    await c.markChapterComplete()

    expect(c.isChapterCompleted(1)).toBe(true)
    expect(toastError).not.toHaveBeenCalled()
  })

  // #435 (D2) : le niveau leçon ne reçoit plus de temps fabriqué. La leçon porte
  // ici `duration_minutes`, la colonne morte que le client relayait : elle ne
  // doit plus atteindre le service.
  it('#435 — la progression leçon ne transmet que le pourcentage', async () => {
    getLesson.mockResolvedValue({ success: true, data: { id: 5, duration_minutes: 30 } })
    apiGet.mockResolvedValue({ success: true, data: [{ id: 1 }, { id: 2 }] })
    markAsCompleted.mockResolvedValue({ success: true })
    const c = await setup()

    await c.markChapterComplete()

    expect(updateProgress).toHaveBeenCalledTimes(1)
    expect(updateProgress.mock.calls[0]).toStrictEqual([5, 50])
    expect(markComplete).not.toHaveBeenCalled()
  })

  // E2E (10/11/2026) : l'élève dont l'inscription est inactive reçoit un 404 sur la leçon, et
  // l'écran lui offrait « Réessayer » : un refus DÉFINITIF n'est pas une panne passagère.
  it('403 ou 404 : refus définitif, aucun nouvel essai offert', async () => {
    for (const status of [403, 404]) {
      getLesson.mockRejectedValue({ response: { status } })
      apiGet.mockResolvedValue({ success: true, data: [] })
      const c = await setup()
      expect(c.error.value).toBeTruthy()
      expect(c.canRetry.value).toBe(false)
    }
  })

  it('panne passagère (500, réseau) : le nouvel essai reste offert', async () => {
    for (const erreur of [{ response: { status: 500 } }, new Error('Network Error')]) {
      getLesson.mockRejectedValue(erreur)
      apiGet.mockResolvedValue({ success: true, data: [] })
      const c = await setup()
      expect(c.error.value).toBe('Impossible de charger le cours. Veuillez réessayer.')
      expect(c.canRetry.value).toBe(true)
    }
  })

  // Revue de #508 : la règle doit AUTORISER les pannes passagères, pas refuser deux statuts.
  it('tout autre refus (400, 401, 409, 422) : définitif, aucun nouvel essai', async () => {
    for (const status of [400, 401, 409, 422]) {
      getLesson.mockRejectedValue({ response: { status } })
      apiGet.mockResolvedValue({ success: true, data: [] })
      const c = await setup()
      expect(c.canRetry.value).toBe(false)
    }
  })

  it('trop de requêtes (429) ou délai dépassé (ECONNABORTED) : le nouvel essai reste offert', async () => {
    for (const erreur of [{ response: { status: 429 } }, Object.assign(new Error('timeout of 30000ms exceeded'), { code: 'ECONNABORTED' })]) {
      getLesson.mockRejectedValue(erreur)
      apiGet.mockResolvedValue({ success: true, data: [] })
      const c = await setup()
      expect(c.canRetry.value).toBe(true)
    }
  })

  it('le motif posé par l’intercepteur (userMessage) est dit, pas un texte deviné du statut', async () => {
    getLesson.mockRejectedValue({ response: { status: 403, data: { reason: 'no_institution' } }, userMessage: 'Motif du catalogue' })
    apiGet.mockResolvedValue({ success: true, data: [] })
    const c = await setup()
    expect(c.error.value).toBe('Motif du catalogue')
    expect(c.canRetry.value).toBe(false)
  })

  // #913 (D1) : l'ouverture d'un chapitre n'est jamais perdue ; le temps d'un chapitre quitté va à CE chapitre.
  describe('#913 (D1) — ouverture et temps des chapitres', () => {
    const T0 = new Date('2026-12-26T10:00:00Z').getTime()
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
      vi.setSystemTime(T0)
      getLesson.mockResolvedValue({ success: true, data: { id: 5 } })
      apiGet.mockResolvedValue({ success: true, data: [{ id: 1 }, { id: 2 }] })
    })
    afterEach(() => { vi.useRealTimers() })

    it('le premier chapitre affiché : son ouverture est écrite (0 s), sans attendre de départ', async () => {
      await setup()
      expect(envoyerTemps.mock.calls).toEqual([[1, 0]])
    })

    it('chapitre suivant après 9 s : les 9 s vont au chapitre QUITTÉ, puis le nouveau s’ouvre', async () => {
      const c = await setup()
      vi.setSystemTime(T0 + 9000)
      c.nextChapter()
      await nextTick()
      expect(envoyerTemps.mock.calls).toEqual([[1, 0], [1, 9], [2, 0]])
    })

    it('la validation porte le temps du segment, qui repart de zéro : rien n’est compté deux fois', async () => {
      markAsCompleted.mockResolvedValue({ success: true })
      const c = await setup()
      vi.setSystemTime(T0 + 11000)
      await c.markChapterComplete()
      expect(markAsCompleted).toHaveBeenCalledWith(1, 11)
      vi.setSystemTime(T0 + 13000)
      window.dispatchEvent(new Event('pagehide'))
      expect(envoyerTemps.mock.calls).toEqual([[1, 0]])
    })
  })
})

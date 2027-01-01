import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import lessonService from '@/services/lesson'
import chapterProgressService from '@/services/chapterProgress'
import { useChapterTime } from '@/composables/useChapterTime'
import api from '@/services/api'
import { toast } from '@/composables/useToast'
import { endpoints } from '@/services/endpoints'
import { extractList } from '@/utils/apiList'
import { estPannePassagere } from '@/utils/pannePassagere'
import { indexDuChapitreDemande } from '@/utils/chapitreDemande'

/**
 * Couche données de StudentLessonView (#H4 ≤300) : charge leçon + chapitres +
 * progression + quiz, gère le chapitre actif, la complétion (chapter_progress ET
 * lesson_progress, cf. #26). L'ouverture et le temps de lecture d'un chapitre sont confiés à
 * useChapterTime (#913 D1). NB : `showQuizPlayer` jamais lu dans le template = dette pré-existante.
 */
export function useStudentLessonView() {
  const route = useRoute()
  const router = useRouter()

  const lesson = ref(null)
  const chapters = ref([])
  const completedChapters = ref(new Set())
  const activeChapterIndex = ref(0)
  const sidebarCollapsed = ref(false)
  const loading = ref(true)
  const error = ref(null)
  // Seule une panne passagère (5xx, 429, réseau) offre un nouvel essai : un refus définitif
  // (403, 404 : leçon non ouverte, inscription inactive ; 400, 401, 409, 422…) n'en offre pas.
  const canRetry = ref(true)
  const markingComplete = ref(false)
  const quizzes = ref({})
  const showQuizPlayer = ref(false)
  const contentAreaRef = ref(null)

  const lessonId = computed(() => parseInt(route.params.id))
  const activeChapter = computed(() => chapters.value[activeChapterIndex.value] || null)
  const chapterQuiz = computed(() => {
    if (!activeChapter.value) return null
    return quizzes.value[activeChapter.value.id] || null
  })
  const overallProgress = computed(() => {
    if (chapters.value.length === 0) return 0
    return Math.round((completedChapters.value.size / chapters.value.length) * 100)
  })

  // #913 (D1) : l'ouverture du chapitre affiché s'écrit dès son affichage ; son temps, au départ (y compris onglet
  // fermé ou page masquée), sur CE chapitre.
  const lecture = useChapterTime(() => activeChapter.value?.id ?? null)

  watch(activeChapterIndex, () => {
    showQuizPlayer.value = false
    // Scroll to top of content
    nextTick(() => {
      if (contentAreaRef.value) contentAreaRef.value.scrollTop = 0
    })
  })

  async function loadAll() {
    loading.value = true
    error.value = null
    canRetry.value = true
    try {
      // Load lesson details
      const lessonRes = await lessonService.getLesson(lessonId.value)
      if (lessonRes.success) {
        lesson.value = lessonRes.data
      }

      // Load chapters
      const chaptersRes = await api.get(endpoints.chapters.ofLesson(lessonId.value))
      if (chaptersRes.success) {
        // #913 (F3) : `?chapitre=` (la fiche de classe, « Voir l'enregistrement ») ouvre la leçon sur CE chapitre.
        // Posés dans le même tour : l'ouverture écrite à l'affichage (useChapterTime) ne vise que lui, jamais le premier.
        chapters.value = extractList(chaptersRes)
        activeChapterIndex.value = indexDuChapitreDemande(chapters.value, route.query?.chapitre)
      }

      // Load chapter progress
      try {
        const progressRes = await api.get(endpoints.lessons.chapterProgress(lessonId.value))
        if (progressRes.success && progressRes.data) {
          const list = progressRes.data.chapters || []
          const completedIds = list
            .filter(c => c.is_completed)
            .map(c => c.chapter_id)
          completedChapters.value = new Set(completedIds)
        }
      } catch (e) {
        // Progress endpoint might not exist yet — graceful fallback
        console.warn('[StudentLesson] Progress endpoint not available:', e.message)
      }

      // Load quizzes for quiz-type chapters
      const quizPromises = chapters.value
        .filter(ch => ch.content_type === 'quiz')
        .map(async (chapter) => {
          try {
            const quizRes = await api.get(endpoints.knowledgeChecks.byChapter(chapter.id))
            if (quizRes.success && quizRes.data) {
              quizzes.value[chapter.id] = quizRes.data
            }
          } catch (e) {
            // Quiz may not exist yet for this chapter — silent
          }
        })
      await Promise.all(quizPromises)
    } catch (err) {
      console.error('[StudentLesson] Load error:', err)
      // #26 : messages spécifiques portés depuis l'ex-vue /lessons/:id.
      const status = err.response?.status
      canRetry.value = estPannePassagere(err)
      if (err.userMessage) {
        // Le motif déjà posé par l'intercepteur (catalogue, à partir du `reason`) prime.
        error.value = err.userMessage
      } else if (status === 403) {
        error.value = "Cette leçon n'est pas encore disponible"
      } else if (status === 404) {
        error.value = 'Leçon introuvable'
      } else {
        error.value = 'Impossible de charger le cours. Veuillez réessayer.'
      }
    } finally {
      loading.value = false
    }
  }

  function setActiveChapter(index) {
    activeChapterIndex.value = index
    // On mobile, collapse sidebar after selection
    if (window.innerWidth < 768) {
      sidebarCollapsed.value = true
    }
  }

  function prevChapter() {
    if (activeChapterIndex.value > 0) {
      activeChapterIndex.value--
    }
  }

  function nextChapter() {
    if (activeChapterIndex.value < chapters.value.length - 1) {
      activeChapterIndex.value++
    }
  }

  function isChapterCompleted(chapterId) {
    return completedChapters.value.has(chapterId)
  }

  async function markChapterComplete() {
    if (!activeChapter.value) return
    markingComplete.value = true
    try {
      await chapterProgressService.markAsCompleted(activeChapter.value.id, lecture.secondesDuSegment())
      completedChapters.value.add(activeChapter.value.id)
      // Force reactivity
      completedChapters.value = new Set(completedChapters.value)
      lecture.repartirDeZero()

      // #26 : synchroniser la progression NIVEAU-LEÇON (table lesson_progress,
      // lue par la page matière / dashboard). Le backend a deux systèmes
      // distincts (chapter_progress vs lesson_progress) : l'ex-vue /lessons/:id
      // alimentait lesson_progress ; on préserve ce comportement ici.
      await syncLessonProgress()

      // Auto-advance to next chapter
      if (activeChapterIndex.value < chapters.value.length - 1) {
        setTimeout(() => {
          activeChapterIndex.value++
        }, 600)
      }
    } catch (err) {
      console.error('[StudentLesson] Mark complete error:', err)
      // #233 : NE PAS marquer le chapitre complété si le serveur a échoué. Sinon
      // l'UI affiche « terminé » alors que chapter_progress/lesson_progress n'ont
      // rien enregistré → progression faussée et désynchronisée au rechargement.
      // On informe l'étudiant (feedback non bloquant) pour qu'il réessaie.
      toast.error(
        err?.userMessage || 'La validation du chapitre a échoué. Veuillez réessayer.'
      )
    } finally {
      markingComplete.value = false
    }
  }

  /**
   * #26 : pont vers la progression niveau-leçon (table lesson_progress).
   * Le backend ne dérive PAS lesson_progress depuis chapter_progress ; cette
   * vue alimente donc les deux pour que la page matière/dashboard reste à jour.
   * Non bloquant : la progression chapitre reste la source fine de vérité.
   */
  async function syncLessonProgress() {
    try {
      // Le pourcentage seul (#435) : le temps passé est déjà compté par
      // chapitre (markAsCompleted / updateTimeSpent), le serveur en dérive le total.
      const percentage = overallProgress.value
      if (percentage >= 100) {
        await lessonService.markComplete(lessonId.value)
      } else {
        await lessonService.updateProgress(lessonId.value, percentage)
      }
    } catch (e) {
      console.warn('[StudentLesson] Sync progression leçon échouée:', e?.message)
    }
  }

  async function onQuizCompleted(resultData) {
    // Mark the chapter as completed if the quiz was passed
    if (resultData && resultData.passed) {
      completedChapters.value.add(activeChapter.value.id)
      completedChapters.value = new Set(completedChapters.value)
    }
    // Refresh quiz data to get updated scores
    if (activeChapter.value) {
      try {
        const quizRes = await api.get(endpoints.knowledgeChecks.byChapter(activeChapter.value.id))
        if (quizRes.success && quizRes.data) {
          quizzes.value[activeChapter.value.id] = quizRes.data
          // Force reactivity
          quizzes.value = { ...quizzes.value }
        }
      } catch (e) {
        // silent
      }
    }
  }

  function onQuizClose() {
    // Nothing special needed — player resets to intro state internally
  }

  function goBack() {
    router.push({ name: 'student-courses' })
  }

  onMounted(() => {
    loadAll()
    // Collapse sidebar on mobile
    if (window.innerWidth < 768) {
      sidebarCollapsed.value = true
    }
  })

  return {
    lesson, chapters, completedChapters, activeChapterIndex, sidebarCollapsed,
    loading, error, canRetry, markingComplete, quizzes, contentAreaRef,
    lessonId, activeChapter, chapterQuiz, overallProgress,
    loadAll, setActiveChapter, prevChapter, nextChapter, isChapterCompleted,
    markChapterComplete, onQuizCompleted, onQuizClose, goBack
  }
}

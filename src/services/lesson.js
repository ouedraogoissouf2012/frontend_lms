import { VALEUR_ABSENTE } from '@/constants/valeursAbsentes'
import api from './api'
import { formatDuration as fmtDuration } from '../utils/formatters'
import { endpoints } from './endpoints'
import { fetchAllPages } from '../utils/fetchAllPages'

// `GET /lessons` est paginé (15 par défaut, `per_page` borné à 100 par FilterLessonsRequest).
const LESSONS_PAGE_SIZE = 100

/** Les badges de progression d'une leçon (`getProgressBadge`). */
const BADGES_PROGRESSION = Object.freeze({
  nonCommence: Object.freeze({ class: 'bg-gray-200 text-gray-600', text: 'Non commencé', color: 'gray' }),
  debute: Object.freeze({ class: 'bg-red-100 text-red-700', text: 'Débuté', color: 'red' }),
  enCours: Object.freeze({ class: 'bg-yellow-100 text-yellow-700', text: 'En cours', color: 'yellow' }),
  presqueTermine: Object.freeze({ class: 'bg-blue-100 text-blue-700', text: 'Presque terminé', color: 'blue' }),
  termine: Object.freeze({ class: 'bg-green-100 text-green-700', text: 'Terminé', color: 'green' }),
})

/**
 * Service pour la gestion des leçons (Lessons)
 */
const lessonService = {
  /**
   * Récupérer la liste des leçons avec filtres
   * @param {Object} params - Filtres (matiere_id, classe_id, type, status, per_page)
   * @returns {Promise}
   */
  async getLessons(params = {}) {
    try {
      const response = await api.get(endpoints.lessons.list, { params })
      // L'intercepteur API retourne déjà response.data, donc response contient { success, message, data }
      return response
    } catch (error) {
      console.error('[LessonService] Erreur getLessons:', error)
      throw error
    }
  },

  /**
   * TOUTES les leçons des filtres, page après page (sans pagination, le serveur n'en rend
   * que 15 : « Mes leçons » était tronqué et ses compteurs faux). Voir fetchAllPages.
   * @param {Object} params - Filtres (enseignant_id, matiere_id, …), sans pagination
   */
  getAllLessons(params = {}) {
    return fetchAllPages((p) => lessonService.getLessons(p), params, LESSONS_PAGE_SIZE)
  },

  /**
   * Récupérer les détails d'une leçon
   * @param {Number} lessonId
   * @returns {Promise}
   */
  async getLesson(lessonId) {
    try {
      const response = await api.get(endpoints.lessons.details(lessonId))
      // L'intercepteur API retourne déjà response.data, donc response contient { success, message, data }
      return response
    } catch (error) {
      console.error('[LessonService] Erreur getLesson:', error)
      throw error
    }
  },

  /**
   * Créer une nouvelle leçon (Enseignant uniquement)
   * @param {Object} lessonData
   * @returns {Promise}
   */
  async createLesson(lessonData) {
    try {
      const response = await api.post(endpoints.lessons.list, lessonData)
      // L'intercepteur API retourne déjà response.data, donc response contient { success, message, data }
      return response
    } catch (error) {
      console.error('[LessonService] Erreur createLesson:', error)
      throw error
    }
  },

  /**
   * Mettre à jour une leçon (Enseignant uniquement)
   * @param {Number} lessonId
   * @param {Object} lessonData
   * @returns {Promise}
   */
  async updateLesson(lessonId, lessonData) {
    try {
      const response = await api.put(endpoints.lessons.details(lessonId), lessonData)
      // L'intercepteur API retourne déjà response.data, donc response contient { success, message, data }
      return response
    } catch (error) {
      console.error('[LessonService] Erreur updateLesson:', error)
      throw error
    }
  },

  /**
   * Supprimer une leçon (Enseignant uniquement)
   * @param {Number} lessonId
   * @returns {Promise}
   */
  async deleteLesson(lessonId) {
    try {
      const response = await api.delete(endpoints.lessons.details(lessonId))
      // L'intercepteur API retourne déjà response.data, donc response contient { success, message, data }
      return response
    } catch (error) {
      console.error('[LessonService] Erreur deleteLesson:', error)
      throw error
    }
  },

  /**
   * Publier une leçon (Enseignant uniquement)
   * @param {Number} lessonId
   * @returns {Promise}
   */
  async publishLesson(lessonId) {
    try {
      const response = await api.post(endpoints.lessons.publish(lessonId))
      // L'intercepteur API retourne déjà response.data, donc response contient { success, message, data }
      return response
    } catch (error) {
      console.error('[LessonService] Erreur publishLesson:', error)
      throw error
    }
  },

  /**
   * Dépublier une leçon (Enseignant uniquement)
   * @param {Number} lessonId
   * @returns {Promise}
   */
  async unpublishLesson(lessonId) {
    try {
      const response = await api.post(endpoints.lessons.unpublish(lessonId))
      // L'intercepteur API retourne déjà response.data, donc response contient { success, message, data }
      return response
    } catch (error) {
      console.error('[LessonService] Erreur unpublishLesson:', error)
      throw error
    }
  },

  /**
   * Récupérer la progression d'une leçon
   * @param {Number} lessonId
   * @returns {Promise}
   */
  async getProgress(lessonId) {
    try {
      const response = await api.get(endpoints.lessons.progress(lessonId))
      return response.data
    } catch (error) {
      console.error('[LessonService] Erreur getProgress:', error)
      throw error
    }
  },

  /**
   * Mettre à jour sa progression (Étudiant)
   *
   * N'envoie PAS `time_spent_minutes` (#435) : le temps passé a une seule source
   * de vérité, `chapter_progress.time_spent_seconds`, déjà enregistrée chapitre
   * par chapitre. Le serveur cumule ce champ (`+=`) : tout ce que le client y
   * mettrait serait un second compteur du même fait. Champ absent ⇒ aucun cumul.
   * @param {Number} lessonId
   * @param {Number} progressPercentage - 0-100
   * @returns {Promise}
   */
  async updateProgress(lessonId, progressPercentage) {
    try {
      const response = await api.post(endpoints.lessons.progress(lessonId), {
        progress_percentage: progressPercentage
      })
      return response.data
    } catch (error) {
      console.error('[LessonService] Erreur updateProgress:', error)
      throw error
    }
  },

  /**
   * Marquer une leçon comme complétée (Étudiant)
   * @param {Number} lessonId
   * @returns {Promise}
   */
  async markComplete(lessonId) {
    try {
      const response = await api.post(endpoints.lessons.complete(lessonId))
      return response.data
    } catch (error) {
      console.error('[LessonService] Erreur markComplete:', error)
      throw error
    }
  },

  /**
   * Noter une leçon (Étudiant)
   * @param {Number} lessonId
   * @param {Number} rating - 1-5 étoiles
   * @param {String} feedback - Commentaire optionnel
   * @returns {Promise}
   */
  async rateLesson(lessonId, rating, feedback = null) {
    try {
      const response = await api.post(endpoints.lessons.rating(lessonId), {
        rating,
        feedback
      })
      return response.data
    } catch (error) {
      console.error('[LessonService] Erreur rateLesson:', error)
      throw error
    }
  },

  /**
   * Obtenir le badge de progression
   * @param {Number} percentage - 0-100
   * @returns {Object} - { class, text, color }
   */
  getProgressBadge(percentage, status) {
    // lms_backend#1147 : l'ÉTAT du serveur prime sur le pourcentage. Du temps écrit commence la leçon
    // (`in_progress`) même à 0 %, et une leçon `completed` est terminée. Sinon, le pourcentage décide.
    if (status === 'completed') return BADGES_PROGRESSION.termine
    if (status === 'in_progress' && percentage === 0) return BADGES_PROGRESSION.debute
    if (percentage === 0) return BADGES_PROGRESSION.nonCommence
    if (percentage < 30) return BADGES_PROGRESSION.debute
    if (percentage < 70) return BADGES_PROGRESSION.enCours
    if (percentage < 100) return BADGES_PROGRESSION.presqueTermine
    return BADGES_PROGRESSION.termine
  },

  /**
   * Formater la durée
   * @param {Number} minutes
   * @returns {String}
   */
  formatDuration(minutes) {
    return fmtDuration(minutes, { fallback: VALEUR_ABSENTE.duree })
  },

  /**
   * Obtenir le badge de type de contenu
   * @param {String} contentType - text, video, pdf, audio, presentation, link, mixed
   * @returns {Object} - { class, text, icon }
   */
  getContentTypeBadge(contentType) {
    const badges = {
      text: { class: 'bg-gray-100 text-gray-700', text: 'Texte', icon: '📝' },
      video: { class: 'bg-red-100 text-red-700', text: 'Vidéo', icon: '🎥' },
      pdf: { class: 'bg-orange-100 text-orange-700', text: 'PDF', icon: '📄' },
      audio: { class: 'bg-purple-100 text-purple-700', text: 'Audio', icon: '🎵' },
      presentation: { class: 'bg-yellow-100 text-yellow-700', text: 'Présentation', icon: '📊' },
      link: { class: 'bg-blue-100 text-blue-700', text: 'Lien', icon: '🔗' },
      mixed: { class: 'bg-indigo-100 text-indigo-700', text: 'Mixte', icon: '📚' }
    }
    return badges[contentType] || badges.text
  },

  /**
   * Obtenir les options de provider vidéo
   * @returns {Array}
   */
  getVideoProviders() {
    return [
      { value: 'youtube', label: 'YouTube', icon: '▶️' },
      { value: 'vimeo', label: 'Vimeo', icon: '🎬' },
      { value: 'local', label: 'Fichier local', icon: '💾' },
      { value: 'other', label: 'Autre', icon: '🌐' }
    ]
  }
}

export default lessonService

import api from './api'
import { endpoints } from './endpoints'
// #296 : normalisation d'enveloppe à la frontière (import RELATIF — contrat).
import { extractList } from '../utils/apiList'
import { invalidResponseError } from './errorHandler'
import { userError } from '../utils/userError'
import { ERROR_MESSAGES } from '../constants/errorMessages'

/**
 * Service LMS — domaine SÉANCES & PRÉSENCES (`/lms/seances/*`, `/lms/attendance*`).
 * Couvre le cycle de vie des séances (hors visio, cf. lmsVisioService) :
 * consultation, participants autorisés, présences, historique, suppression.
 *
 * NOTE intercepteur : api.js retourne déjà response.data (ne pas refaire .data ici).
 */
export const lmsSeancesService = {
  /**
   * Récupérer séances à venir avec filtres
   * @param {Object} params - { days, teacher_id, classe_id }
   * @returns {Promise<{success: boolean, data: Array, meta: Object}>} le CORPS, non
   *   déballé : la liste est `data` (LMSSeancesListController::upcomingSeances).
   */
  async getUpcomingSeances(params = {}) {
    try {
      // Timeout global (constants/http.js), sans surcharge : le garde-fou de
      // 5 s (PR #208) visait un endpoint qui parcourait les 452 matieres du
      // tenant et tournait 120 s. N+1 corrige cote backend (PR #725) — il
      // repond desormais en 0,17-0,53 s. Garder 5 s ici en ferait un piege :
      // cet appel echouerait 6x plus tot que tout le reste, sans raison visible.
      return await api.get(endpoints.lms.seances.upcoming, { params })
    } catch (error) {
      console.error('Erreur récupération séances à venir:', error)
      throw error
    }
  },

  /**
   * Récupérer détails complets d'une séance (avec infos visio et fenêtre temporelle)
   * @param {number} seanceId
   * @returns {Promise<Object>} { seance, visio, participants }
   */
  async getSeanceDetails(seanceId) {
    try {
      return await api.get(endpoints.lms.seances.details(seanceId))
    } catch (error) {
      console.error('Erreur récupération détails séance:', error)
      throw error
    }
  },

  /**
   * Valider l'accès d'un participant à une séance
   * @param {number} seanceId
   * @param {number} userId
   * @returns {Promise<Object>} { authorized, reason, user_role, seance }
   */
  async validateParticipant(seanceId, userId) {
    try {
      return await api.post(endpoints.lms.seances.validateParticipant(seanceId), {
        user_id: userId
      })
    } catch (error) {
      console.error('Erreur validation participant:', error)
      throw error
    }
  },

  /**
   * Synchroniser attendances depuis session vidéo
   * @param {number} seanceId
   * @param {string} date - 'YYYY-MM-DD'
   * @param {Array} participants - [{ user_id, joined_at, left_at, duration_minutes }]
   * @returns {Promise<Object>}
   */
  async syncVideoAttendances(seanceId, date, participants) {
    try {
      return await api.post(endpoints.lms.attendance.fromVideoSession, {
        seance_cours_id: seanceId,
        date,
        participants
      })
    } catch (error) {
      console.error('Erreur sync attendances vidéo:', error)
      throw error
    }
  },

  /**
   * Récupérer les séances de l'enseignant connecté
   * @param {boolean} forceRefresh - Si true, bypass le cache KLASSCI
   * @returns {Promise<Array>} tableau des séances (dé-wrap à la frontière, #296)
   */
  async getMyTeachingSeances(forceRefresh = false) {
    const params = forceRefresh ? { refresh: true } : {}
    // #296 : dé-wrap à la frontière → tableau canonique.
    return extractList(await api.get(endpoints.lms.seances.myTeaching, { params }), ['seances'])
  },

  /**
   * Récupérer les séances/cours de l'étudiant connecté
   * @param {boolean} forceRefresh - Si true, bypass le cache KLASSCI
   * @returns {Promise<Object>} { success, data: [...] }
   */
  async getMyClassesSeances(forceRefresh = false) {
    try {
      const params = forceRefresh ? { refresh: true } : {}
      return await api.get(endpoints.lms.seances.myClasses, { params })
    } catch (error) {
      console.error('Erreur récupération mes cours étudiant:', error)
      throw error
    }
  },

  /**
   * Masquer une séance (étudiant uniquement)
   * @param {number} seanceId
   * @returns {Promise<Object>} { success, message }
   */
  async hideSeance(seanceId) {
    try {
      return await api.post(endpoints.lms.seances.hide(seanceId))
    } catch (error) {
      console.error('Erreur masquage séance:', error)
      throw error
    }
  },

  /**
   * Réafficher une séance (étudiant uniquement)
   * @param {number} seanceId
   * @returns {Promise<Object>} { success, message }
   */
  async unhideSeance(seanceId) {
    try {
      return await api.post(endpoints.lms.seances.unhide(seanceId))
    } catch (error) {
      console.error('Erreur réaffichage séance:', error)
      throw error
    }
  },

  /**
   * Récupérer l'historique des présences (accessible même si séances archivées)
   * @param {Object} params - { page, per_page, date_from, date_to, seance_id }
   * @returns {Promise<Object>} { success, data: [...], pagination: {...} }
   */
  async getAttendanceHistory(params = {}) {
    try {
      return await api.get(endpoints.lms.attendance.history, { params })
    } catch (error) {
      console.error('Erreur récupération historique présences:', error)
      throw error
    }
  },

  /**
   * Récupère l'historique des séances avec statistiques de présences
   * @param {Object} params - { page, per_page, date_from, date_to, search }
   * @returns {Promise<Object>} { success, data: [...], pagination: {...} }
   */
  async getSeancesHistory(params = {}) {
    try {
      return await api.get(endpoints.lms.seances.history, { params })
    } catch (error) {
      console.error('Erreur récupération historique séances:', error)
      throw error
    }
  },

  /**
   * Récupère les détails des présences pour une séance spécifique
   * @param {Number} seanceId - ID de la séance
   * @returns {Promise<Object>} { success, seance: {...}, statistics: {...}, attendances: [...] }
   */
  async getSeanceAttendances(seanceId) {
    try {
      return await api.get(endpoints.lms.seances.attendances(seanceId))
    } catch (error) {
      console.error('Erreur récupération présences séance:', error)
      throw error
    }
  },

  /**
   * Crée une séance LOCALE (école créée depuis le LMS) — POST /lms/seances, 201.
   * @param {{ titre: string, date_seance: string, classe_id?: number, classe_nom?: string, matiere_nom?: string }} charge
   * @returns {Promise<Object>} la séance créée
   */
  async createSeance(charge) {
    const response = await api.post(endpoints.lms.seances.store, charge)
    // Faux succès : une réponse sans « success: true » n'a rien créé de connu.
    if (response?.success !== true) throw invalidResponseError('POST séance sans success', response)
    return response.data
  },

  /**
   * #871 (lms_backend#1941, point 3) : les enseignants que la gestion peut nommer responsables d'une séance du couple
   * classe + matière (`data`, par nom), et celui que le serveur propose (`meta.responsable_propose_id`). Une réponse
   * sans succès ou sans liste lève : elle ne devient jamais « aucun éligible ».
   * @param {{ classeId: number, matiereId: number }} couple
   * @returns {Promise<{ eligibles: Array<{ id: number, nom: string, activation_en_attente: ?boolean }>, proposeId: ?number }>}
   */
  async getResponsablesEligibles({ classeId, matiereId }) {
    const response = await api.get(endpoints.lms.seances.responsablesEligibles, { params: { classe_id: classeId, matiere_id: matiereId } })
    if (response?.success !== true || !Array.isArray(response.data)) throw invalidResponseError('GET responsables éligibles sans success', response)
    const propose = response.meta?.responsable_propose_id
    return { eligibles: response.data, proposeId: Number.isInteger(propose) ? propose : null }
  },

  /**
   * L'appel d'une séance (lms_backend#1649, #719) : la classe, chaque élève avec sa marque et sa présence visio.
   * @param {number} seanceId
   * @returns {Promise<{ seance_id: number, eleves: Array<Object> }>}
   */
  async getAppel(seanceId) {
    const response = await api.get(endpoints.lms.seances.appel(seanceId))
    if (response?.success !== true) throw invalidResponseError('GET appel sans success', response)
    return response.data
  },

  /**
   * Saisit ou corrige l'appel (PUT) ; rend l'appel relu.
   * @param {number} seanceId
   * @param {Array<{ user_id: number, mark: string }>} marques
   * @returns {Promise<{ seance_id: number, eleves: Array<Object> }>}
   */
  async saveAppel(seanceId, marques) {
    const response = await api.put(endpoints.lms.seances.appel(seanceId), { marques })
    if (response?.success !== true) throw invalidResponseError('PUT appel sans success', response)
    return response.data
  },

  /**
   * Modifie une séance LOCALE — PUT /lms/seances/{id}, 200 (lms_backend#1121). La matière ne change pas.
   * @param {number} seanceId
   * @param {{ titre: string, date_seance: string, classe_id: ?number, classe_nom: ?string }} charge
   * @returns {Promise<Object>} la séance relue
   */
  async updateSeance(seanceId, charge) {
    const response = await api.put(endpoints.lms.seances.update(seanceId), charge)
    // Faux succès : une réponse sans « success: true » n'a rien modifié de connu.
    if (response?.success !== true) throw invalidResponseError('PUT séance sans success', response)
    return response.data
  },

  /**
   * Supprime une séance
   * @param {Number} seanceId - ID de la séance
   * @returns {Promise<Object>}
   */
  async deleteSeance(seanceId) {
    try {
      return await api.delete(endpoints.lms.seances.delete(seanceId))
    } catch (error) {
      console.error('Erreur suppression séance:', error)
      throw error
    }
  },

  /**
   * Supprime une séance désignée par son id LOCAL : la porte de l'historique (#623, lms_backend#1154).
   * La porte historique (`deleteSeance`) reste celle du calendrier, qui envoie l'id KLASSCI.
   * Un id qui n'est pas un entier positif n'est jamais envoyé : on ne devine aucun id.
   * @param {number} seanceId - id local (`seances.id`), tel que l'historique le rend
   * @returns {Promise<Object>} la réponse `{ success: true, message }`
   */
  async deleteLocalSeance(seanceId) {
    if (!Number.isInteger(seanceId) || seanceId < 1) throw userError(ERROR_MESSAGES.seanceIdentifiantIllisible)
    const response = await api.delete(endpoints.lms.seances.deleteLocal(seanceId))
    // Faux succès : une réponse sans « success: true » n'a rien supprimé de connu.
    if (response?.success !== true) throw invalidResponseError('DELETE séance locale sans success', response)
    return response
  }
}

export default lmsSeancesService

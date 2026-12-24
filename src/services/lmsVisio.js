import api from './api'
import { endpoints } from './endpoints'
// Import relatif : le runner natif des tests de contrat ne résout pas l'alias @.
import { normalizeError } from './errorHandler'

/** Un refus rendu en 200 devient une erreur lisible par le catalogue (normalizeError). */
function refusDeJoin(corps) {
  const erreur = new Error('Entrée en visio refusée')
  erreur.response = { status: 200, data: { success: false, reason: corps.reason ?? null } }
  erreur.userMessage = normalizeError(erreur).userMessage
  return erreur
}

/**
 * Service LMS — domaine VISIO (`/lms/seances/{id}/{toggle,activate,...}-visio`, join/leave/heartbeat).
 * Cycle de vie de la visioconférence d'une séance.
 *
 * NOTE intercepteur : api.js retourne déjà response.data (ne pas refaire .data ici).
 */
export const lmsVisioService = {
  /**
   * Toggle visio pour une séance (coordinateurs uniquement)
   * @param {number} seanceId
   * @param {boolean} enabled
   * @param {string} visioType - 'jitsi'|'zoom'|'teams'|'bbb'
   * @returns {Promise<Object>}
   */
  async toggleVisio(seanceId, enabled, visioType = 'jitsi') {
    try {
      return await api.post(endpoints.lms.visio.toggle(seanceId), {
        enabled,
        visio_type: visioType
      })
    } catch (error) {
      console.error('Erreur toggle visio:', error)
      throw error
    }
  },

  /**
   * Activer la visio pour une séance (enseignant)
   * @param {number} seanceId
   * @returns {Promise<Object>}
   */
  async activateVisio(seanceId) {
    try {
      return await api.post(endpoints.lms.visio.activate(seanceId))
    } catch (error) {
      console.error('Erreur activation visio:', error)
      throw error
    }
  },

  /**
   * Désactiver la visio pour une séance (enseignant)
   * @param {number} seanceId
   * @returns {Promise<Object>}
   */
  async deactivateVisio(seanceId) {
    try {
      return await api.post(endpoints.lms.visio.deactivate(seanceId))
    } catch (error) {
      console.error('Erreur désactivation visio:', error)
      throw error
    }
  },

  /**
   * Démarrer la visio (enseignant)
   * @param {number} seanceId
   * @returns {Promise<Object>}
   */
  async startVisio(seanceId) {
    try {
      return await api.post(endpoints.lms.visio.start(seanceId))
    } catch (error) {
      console.error('Erreur démarrage visio:', error)
      throw error
    }
  },

  /**
   * Terminer la visio (enseignant)
   * @param {number} seanceId
   * @returns {Promise<Object>}
   */
  async endVisio(seanceId) {
    try {
      return await api.post(endpoints.lms.visio.end(seanceId))
    } catch (error) {
      console.error('Erreur fin visio:', error)
      throw error
    }
  },

  /**
   * Rejoindre une visio (étudiant)
   * @param {number} seanceId
   * @returns {Promise<Object>}
   */
  async joinVisio(seanceId) {
    try {
      const reponse = await api.post(endpoints.lms.visio.join(seanceId))
      // #429 : le serveur rend aussi un REFUS en 200 ({ success: true, authorized: false,
      // reason }). C'est un refus, pas une entrée : il est rejeté ici, à la frontière, avec
      // son motif (même catalogue que les 403). Sans cela, le store bâtissait une salle depuis
      // une réponse sans salle, puis « compensait » par un leave d'un join qui n'a rien écrit.
      // Le jour où le serveur rendra un 403, cette branche restera juste et inerte.
      if (reponse?.authorized === false) throw refusDeJoin(reponse)
      return reponse
    } catch (error) {
      console.error('Erreur rejoindre visio:', error)
      throw error
    }
  },

  /**
   * Enregistrer la sortie d'un participant de la visio
   * @param {number} seanceId
   * @returns {Promise<Object>}
   */
  async leaveVisio(seanceId) {
    try {
      return await api.post(endpoints.lms.visio.leave(seanceId))
    } catch (error) {
      console.error('Erreur leave visio:', error)
      throw error
    }
  },

  /**
   * Envoyer un heartbeat (ping d'activité) pour le participant
   * @param {number} seanceId
   * @returns {Promise<Object>}
   */
  async heartbeatVisio(seanceId) {
    try {
      return await api.post(endpoints.lms.visio.heartbeat(seanceId))
    } catch (error) {
      console.error('Erreur heartbeat visio:', error)
      throw error
    }
  },

  /**
   * Récupérer la liste des participants CONNECTÉS à une visio.
   * @param {number} seanceId
   * @returns {Promise<Object>}
   */
  async getVisioParticipants(seanceId) {
    try {
      return await api.get(endpoints.lms.visio.participants(seanceId))
    } catch (error) {
      console.error('Erreur récupération participants:', error)
      throw error
    }
  },

  /**
   * Récupérer le statut d'enregistrement d'une séance visio.
   * @param {number|string} seanceId
   * @returns {Promise<Object>}
   */
  /**
   * La participation visio en cours de l'utilisateur courant, ou `null` (#673).
   *
   * Aucun identifiant n'est transmis : le serveur résout la participation par
   * l'utilisateur authentifié. Il ne délivre aucun jeton — l'appelant rappelle
   * `joinVisio`, qui revérifie l'autorisation et taille la clé de salle.
   *
   * @returns {Promise<Object>}
   */
  async getActiveVisioParticipation() {
    try {
      return await api.get(endpoints.lms.visio.activeParticipation())
    } catch (error) {
      console.error('Erreur récupération participation visio active:', error)
      throw error
    }
  },

  /**
   * Lit le consentement visio du porteur, cote SERVEUR (#716).
   *
   * C'est desormais la source de verite : `localStorage` ne sert plus que de
   * cache, et ne prouve rien en cas de controle.
   *
   * @returns {Promise<Object>}
   */
  async getVisioConsent() {
    try {
      return await api.get(endpoints.lms.visio.consent())
    } catch (error) {
      console.error('Erreur lecture consentement visio:', error)
      throw error
    }
  },

  /**
   * Depose le consentement du porteur (#716).
   *
   * Les trois finalites sont obligatoires cote serveur : un consentement
   * partiellement renseigne n'a pas de sens juridique.
   *
   * @param {{captation: boolean, diffusion: boolean, reutilisation: boolean}} choix
   * @returns {Promise<Object>}
   */
  async saveVisioConsent(choix) {
    try {
      return await api.post(endpoints.lms.visio.consent(), choix)
    } catch (error) {
      console.error('Erreur depot consentement visio:', error)
      throw error
    }
  },

  async getVisioRecording(seanceId) {
    try {
      return await api.get(endpoints.lms.visio.recordingStatus(seanceId))
    } catch (error) {
      console.error('Erreur récupération statut enregistrement:', error)
      throw error
    }
  },

  /**
   * Démarrer l'enregistrement d'une séance visio (enseignant autorisé).
   * @param {number|string} seanceId
   * @returns {Promise<Object>}
   */
  async startVisioRecording(seanceId) {
    try {
      return await api.post(endpoints.lms.visio.recordingStart(seanceId))
    } catch (error) {
      console.error('Erreur démarrage enregistrement:', error)
      throw error
    }
  },

  /**
   * Arrêter l'enregistrement d'une séance visio (enseignant autorisé).
   * @param {number|string} seanceId
   * @returns {Promise<Object>}
   */
  async stopVisioRecording(seanceId) {
    try {
      return await api.post(endpoints.lms.visio.recordingStop(seanceId))
    } catch (error) {
      console.error('Erreur arrêt enregistrement:', error)
      throw error
    }
  },

  /**
   * #897 — les apprenants connectés à la visio, avec leur Captation et leur Diffusion (modérateur seul).
   * @param {number|string} seanceId
   */
  getIntervenantsVisio(seanceId) {
    return api.get(endpoints.lms.visio.recordingIntervenants(seanceId))
  },

  /**
   * #897 — rendre la parole à un apprenant pendant l'enregistrement : 201 ou 200 consigné, 409 ou 422 refusé.
   * @param {number|string} seanceId
   * @param {number} userId
   */
  donnerLaParole(seanceId, userId) {
    return api.post(endpoints.lms.visio.recordingIntervenants(seanceId), { user_id: userId })
  },
}

export default lmsVisioService

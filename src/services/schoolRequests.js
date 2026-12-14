import api from './api'
import { endpoints } from './endpoints'

/** #781 : les statuts qu'une demande TRAITÉE peut porter (lms#1882, `GET /admin/school-requests?statut=`). */
const STATUTS_TRAITES = Object.freeze(['validee', 'refusee'])

export const schoolRequestsService = {
  /** La file d'attente : sans `statut`, le serveur sert `en_attente`, la plus ancienne d'abord. */
  list(page = 1) {
    return api.get(endpoints.admin.schoolRequests.list, { params: { page, per_page: 25 } })
  },

  /**
   * #781 : les demandes traitées d'UN statut, la décision la plus récente d'abord. Un statut hors contrat ne part pas :
   * le serveur le refuserait en 422.
   */
  traitees(statut, page = 1) {
    if (!STATUTS_TRAITES.includes(statut)) {
      return Promise.reject(new Error(`Demandes traitées : statut inconnu « ${statut} ».`))
    }
    return api.get(endpoints.admin.schoolRequests.list, { params: { statut, page, per_page: 25 } })
  },

  validate(id, slug) {
    const body = slug ? { slug } : {}
    return api.post(endpoints.admin.schoolRequests.validate(id), body)
  },

  refuse(id, motif_refus) {
    return api.post(endpoints.admin.schoolRequests.refuse(id), { motif_refus })
  },
}

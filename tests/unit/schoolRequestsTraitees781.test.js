/**
 * #781 — le service lit les demandes TRAITÉES (lms#1882 : `GET /admin/school-requests?statut=validee|refusee`).
 *
 * Un statut par appel : c'est le contrat du serveur, paginé, la décision la plus récente d'abord. La file d'attente
 * (`list`) garde son appel d'avant, sans `statut` : le serveur sert alors `en_attente` par défaut.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('@/services/api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

import api from '@/services/api'
import { schoolRequestsService } from '@/services/schoolRequests'

describe('#781 — schoolRequestsService.traitees', () => {
  beforeEach(() => {
    api.get.mockReset()
    api.get.mockResolvedValue({ data: [] })
  })

  it('lit les demandes validées, page 1 par défaut', async () => {
    await schoolRequestsService.traitees('validee')

    expect(api.get).toHaveBeenCalledWith('/admin/school-requests', { params: { statut: 'validee', page: 1, per_page: 25 } })
  })

  it('lit les demandes refusées, à la page demandée', async () => {
    await schoolRequestsService.traitees('refusee', 3)

    expect(api.get).toHaveBeenCalledWith('/admin/school-requests', { params: { statut: 'refusee', page: 3, per_page: 25 } })
  })

  it('un statut hors contrat ne part pas : le serveur le refuserait en 422', async () => {
    await expect(schoolRequestsService.traitees('en_attente')).rejects.toThrow(/statut/)
    await expect(schoolRequestsService.traitees('toutes')).rejects.toThrow(/statut/)
    expect(api.get).not.toHaveBeenCalled()
  })

  it('la file d’attente garde son appel d’avant, sans statut', async () => {
    await schoolRequestsService.list(2)

    expect(api.get).toHaveBeenCalledWith('/admin/school-requests', { params: { page: 2, per_page: 25 } })
  })
})

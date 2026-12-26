/**
 * #869 (recette du 22/12, T36) — retirer un enseignant d'une matière d'une classe : `PATCH /classes/{c}/matieres/{m}`
 * avec `enseignant_id` SEUL. Le PATCH du serveur ne change qu'un champ envoyé (UpdateClasseMatiereRequest) : envoyer
 * aussi `coefficient: null` effacerait le coefficient propre de la classe. La matière reste au programme.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({ patch: vi.fn() }))
vi.mock('@/services/api', () => ({ default: { patch: (...a) => s.patch(...a) } }))

import { localCatalogueService } from '@/services/localCatalogue'

beforeEach(() => {
  s.patch.mockReset().mockResolvedValue({ success: true, data: { classe_id: 11, matiere_id: 1, enseignant_id: null, coefficient: 3 } })
})

describe('#869 — designerEnseignant', () => {
  it('envoie `enseignant_id` seul, jamais le coefficient', async () => {
    await localCatalogueService.designerEnseignant(11, 1, null)
    expect(s.patch).toHaveBeenCalledWith('/classes/11/matieres/1', { enseignant_id: null })
  })

  it('désigne un enseignant par son id', async () => {
    s.patch.mockResolvedValue({ success: true, data: { classe_id: 11, matiere_id: 1, enseignant_id: 7 } })
    await localCatalogueService.designerEnseignant(11, 1, 7)
    expect(s.patch).toHaveBeenCalledWith('/classes/11/matieres/1', { enseignant_id: 7 })
  })

  it('une réponse qui ne relit pas la ligne est refusée', async () => {
    s.patch.mockResolvedValue({ success: true, data: { matiere_id: 2 } })
    await expect(localCatalogueService.designerEnseignant(11, 1, null)).rejects.toBeTruthy()
  })
})

/**
 * #871 (lms_backend#1941, point 3) — la lecture des responsables éligibles d'un couple classe + matière :
 * `GET /lms/seances/responsables-eligibles?classe_id=&matiere_id=` (jumelle v1, permission `seances.gerer`). Le corps
 * rend `data[] {id, nom, activation_en_attente}` et `meta.responsable_propose_id`. Une réponse sans `success: true`, ou
 * sans liste, n'est jamais prise pour « aucun éligible » : elle lève.
 * Le motif `responsable_non_eligible` (422) a son message au catalogue, sans le texte du serveur.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/services/api', () => ({ default: { get: (...a) => h.get(...a) } }))

import { lmsSeancesService } from '@/services/lmsSeances'
import { endpoints } from '@/services/endpoints'
import { messageForReason } from '@/services/errorHandler'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

beforeEach(() => {
  h.get.mockReset()
})

describe('#871 — getResponsablesEligibles', () => {
  it('lit la route du couple et rend les éligibles et le proposé', async () => {
    const eligibles = [{ id: 40, nom: 'Awa Koné', activation_en_attente: false }, { id: 41, nom: 'Paul Yao', activation_en_attente: true }]
    h.get.mockResolvedValue({ success: true, data: eligibles, meta: { responsable_propose_id: 40 } })
    const lu = await lmsSeancesService.getResponsablesEligibles({ classeId: 11, matiereId: 5 })
    expect(endpoints.lms.seances.responsablesEligibles).toBe('/lms/seances/responsables-eligibles')
    expect(h.get).toHaveBeenCalledWith('/lms/seances/responsables-eligibles', { params: { classe_id: 11, matiere_id: 5 } })
    expect(lu).toEqual({ eligibles, proposeId: 40 })
  })

  it('aucun proposé : null, jamais un id inventé', async () => {
    h.get.mockResolvedValue({ success: true, data: [], meta: { responsable_propose_id: null } })
    expect(await lmsSeancesService.getResponsablesEligibles({ classeId: 11, matiereId: 5 })).toEqual({ eligibles: [], proposeId: null })
    h.get.mockResolvedValue({ success: true, data: [] })
    expect((await lmsSeancesService.getResponsablesEligibles({ classeId: 11, matiereId: 5 })).proposeId).toBeNull()
  })

  it.each([
    ['sans success', { data: [] }],
    ['success faux', { success: false, data: [] }],
    ['sans liste', { success: true, data: null }],
  ])('une réponse %s lève', async (_, corps) => {
    h.get.mockResolvedValue(corps)
    await expect(lmsSeancesService.getResponsablesEligibles({ classeId: 11, matiereId: 5 })).rejects.toBeTruthy()
  })
})

describe('#871 — le motif responsable_non_eligible', () => {
  it('a son message, qui n’est ni le générique ni un code', () => {
    const message = messageForReason('responsable_non_eligible')
    expect(typeof message).toBe('string')
    expect(message).not.toBe(ERROR_MESSAGES.validation)
    expect(message).not.toMatch(/[a-z]+_[a-z_]+/)
    expect(message).toContain('responsable')
  })
})

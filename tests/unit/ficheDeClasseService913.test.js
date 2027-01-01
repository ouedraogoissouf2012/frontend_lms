/**
 * #913 (F3) — le service de la fiche de classe (lms_backend#1975) : les deux chemins du contrat, la plage envoyée
 * seulement entière, et une réponse hors contrat REFUSÉE plutôt qu'affichée comme une classe vide.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { FICHE_AUTONOME } from '../fixtures/api/ficheDeClasse'

const get = vi.fn()
vi.mock('@/services/api', () => ({ default: { get: (...a) => get(...a) } }))

import { endpoints } from '@/services/endpoints'
import { lireFicheDeClasse, lireMesClasses } from '@/services/ficheDeClasse'

beforeEach(() => { get.mockReset() })

describe('#913 — les chemins', () => {
  it('ceux du contrat, sans préfixe inventé', () => {
    expect(endpoints.ficheDeClasse.mesClasses).toBe('/lms/eleve/classes')
    expect(endpoints.ficheDeClasse.programme(9101)).toBe('/lms/classes/9101/programme')
  })
})

describe('#913 — les classes de l’apprenant', () => {
  it('rend la liste du serveur', async () => {
    get.mockResolvedValue({ success: true, data: [{ id: 21, libelle: 'Terminale D2' }] })
    await expect(lireMesClasses()).resolves.toEqual([{ id: 21, libelle: 'Terminale D2' }])
    expect(get).toHaveBeenCalledWith('/lms/eleve/classes')
  })

  it('refuse une réponse hors contrat', async () => {
    get.mockResolvedValue({ success: true, data: { classes: [] } })
    await expect(lireMesClasses()).rejects.toMatchObject({ message: 'Réponse inattendue : classes de l’apprenant' })
    get.mockResolvedValue({ success: true, data: [{ id: '21', libelle: 'Terminale D2' }] })
    await expect(lireMesClasses()).rejects.toThrow('Réponse inattendue')
  })
})

describe('#913 — la fiche d’une classe', () => {
  it('sans plage, aucun paramètre : le serveur choisit (sous-période en cours, sinon −8 à +4 semaines)', async () => {
    get.mockResolvedValue({ success: true, data: FICHE_AUTONOME })
    await expect(lireFicheDeClasse(21)).resolves.toBe(FICHE_AUTONOME)
    expect(get).toHaveBeenCalledWith('/lms/classes/21/programme', { params: {} })
  })

  it('une plage part entière, jamais à moitié (le serveur refuse `du` sans `au`)', async () => {
    get.mockResolvedValue({ success: true, data: FICHE_AUTONOME })
    await lireFicheDeClasse(21, { du: '2027-01-04', au: '2027-01-31' })
    expect(get).toHaveBeenLastCalledWith('/lms/classes/21/programme', { params: { du: '2027-01-04', au: '2027-01-31' } })
    await lireFicheDeClasse(21, { du: '2027-01-04' })
    expect(get).toHaveBeenLastCalledWith('/lms/classes/21/programme', { params: {} })
  })

  it('refuse une fiche sans semaines, ou dont une semaine n’a pas ses listes', async () => {
    get.mockResolvedValue({ success: true, data: { ...FICHE_AUTONOME, semaines: null } })
    await expect(lireFicheDeClasse(21)).rejects.toThrow('Réponse inattendue : fiche de classe')
    get.mockResolvedValue({ success: true, data: { ...FICHE_AUTONOME, semaines: [{ debut: '2027-01-04', seances: [] }] } })
    await expect(lireFicheDeClasse(21)).rejects.toThrow('Réponse inattendue : fiche de classe')
  })
})

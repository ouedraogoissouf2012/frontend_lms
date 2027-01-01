/**
 * #867-a (CL05, CL12) — la liste des classes locales dit son nombre et distingue ses états vides.
 * - `total` : `meta.total` de la réponse, jamais inventé (absent → null) ;
 * - `etatVide` : null quand la page a des classes ou sur une erreur ; « sans-classe » quand l'école n'en a AUCUNE ;
 *   « aucun-resultat » quand des classes existent hors de ces filtres. Sans filtre, une page vide suffit à le dire ;
 *   avec un filtre, une lecture SANS filtre tranche ; si elle échoue, rien ne permet de dire « aucune classe » :
 *   « aucun-resultat » (l'école a peut-être des classes) ;
 * - `effacerFiltres` : statut et places vidés, la page 1 relue.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const listClasses = vi.fn()
vi.mock('@/services/enrolmentCodes', () => ({ enrolmentCodesService: { listClasses: (...a) => listClasses(...a) } }))
vi.mock('@/composables/useConfirm', () => ({ useConfirm: () => ({ confirm: vi.fn() }) }))

import { useEnrolmentCodes } from '@/composables/useEnrolmentCodes'

const page = (n, total = n) => ({ data: Array.from({ length: n }, (_, i) => ({ id: i + 1 })), meta: { current_page: 1, last_page: 1, total } })

beforeEach(() => {
  listClasses.mockReset()
})

describe('#867-a — le nombre de classes', () => {
  it('lit meta.total', async () => {
    listClasses.mockResolvedValue(page(3, 27))
    const api = useEnrolmentCodes()
    await api.load(1)
    expect(api.total.value).toBe(27)
    expect(api.etatVide.value).toBeNull()
  })

  it('sans meta.total : null, jamais un nombre inventé', async () => {
    listClasses.mockResolvedValue({ data: [{ id: 1 }] })
    const api = useEnrolmentCodes()
    await api.load(1)
    expect(api.total.value).toBeNull()
  })
})

describe('#867-a — les états vides', () => {
  it('filtre par défaut (actives), page vide, l’école n’a aucune classe : « sans-classe »', async () => {
    listClasses.mockResolvedValueOnce(page(0)).mockResolvedValueOnce(page(0))
    const api = useEnrolmentCodes()
    await api.load(1)
    expect(api.etatVide.value).toBe('sans-classe')
    expect(listClasses).toHaveBeenLastCalledWith(1, { statut: '', places: '' })
  })

  it('filtre posé, page vide, des classes existent ailleurs : « aucun-resultat »', async () => {
    listClasses.mockResolvedValueOnce(page(0)).mockResolvedValueOnce(page(1, 4))
    const api = useEnrolmentCodes()
    await api.load(1)
    expect(api.etatVide.value).toBe('aucun-resultat')
    expect(api.total.value).toBe(0)
  })

  it('aucun filtre, page vide : « sans-classe » sans seconde lecture', async () => {
    listClasses.mockResolvedValueOnce(page(0))
    const api = useEnrolmentCodes()
    api.filtres.statut = ''
    await api.load(1)
    expect(api.etatVide.value).toBe('sans-classe')
    expect(listClasses).toHaveBeenCalledTimes(1)
  })

  it('la lecture sans filtre échoue : « aucun-resultat », jamais « sans-classe » par défaut', async () => {
    listClasses.mockResolvedValueOnce(page(0)).mockRejectedValueOnce(new Error('réseau'))
    const api = useEnrolmentCodes()
    await api.load(1)
    expect(api.etatVide.value).toBe('aucun-resultat')
    expect(api.error.value).toBe('')
  })

  it('une erreur de chargement : aucun état vide', async () => {
    listClasses.mockRejectedValueOnce({ userMessage: 'Service indisponible.' })
    const api = useEnrolmentCodes()
    await api.load(1)
    expect(api.error.value).toBe('Service indisponible.')
    expect(api.etatVide.value).toBeNull()
    expect(api.peutReessayer.value).toBe(true)
  })

  it('« Réessayer » sur une panne passagère (503) seulement, jamais sur un refus (403)', async () => {
    listClasses.mockRejectedValueOnce({ response: { status: 403 }, userMessage: 'Accès refusé.' })
    const api = useEnrolmentCodes()
    await api.load(1)
    expect(api.peutReessayer.value).toBe(false)
    listClasses.mockRejectedValueOnce({ response: { status: 503 }, userMessage: 'Service indisponible.' })
    await api.load(1)
    expect(api.peutReessayer.value).toBe(true)
  })

  it('« Effacer les filtres » vide statut et places, et relit la page 1', async () => {
    listClasses.mockResolvedValue(page(2))
    const api = useEnrolmentCodes()
    api.filtres.places = 'pleine'
    await api.effacerFiltres()
    expect([api.filtres.statut, api.filtres.places]).toEqual(['', ''])
    expect(listClasses).toHaveBeenLastCalledWith(1, expect.objectContaining({ statut: '', places: '' }))
    expect(api.etatVide.value).toBeNull()
  })
})

import { describe, expect, it, vi, beforeEach } from 'vitest'

const list = vi.fn()
const createProgram = vi.fn()
const listPrograms = vi.fn()
const createPeriod = vi.fn()
const transition = vi.fn()
const confirmMock = vi.fn()
vi.mock('@/services/trainingSessions', () => ({
  trainingSessionsService: {
    list: (...a) => list(...a),
    createProgram: (...a) => createProgram(...a),
    listPrograms: (...a) => listPrograms(...a),
    createPeriod: (...a) => createPeriod(...a),
    transition: (...a) => transition(...a),
  },
}))
vi.mock('@/composables/useConfirm', () => ({ useConfirm: () => ({ confirm: (...a) => confirmMock(...a) }) }))

import { useAdminTrainingSessions, libellePhase } from '@/composables/useAdminTrainingSessions'
import { normalizeError } from '@/services/errorHandler'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

describe('useAdminTrainingSessions (#391)', () => {
  beforeEach(() => {
    list.mockReset()
    createProgram.mockReset()
    createPeriod.mockReset()
  })

  it('extrait la liste paginee', async () => {
    list.mockResolvedValue({
      data: [{ id: 1, libelle: 'Promo', status: 'brouillon', phase: 'a_venir' }],
      meta: { current_page: 1, last_page: 1 },
    })
    const api = useAdminTrainingSessions()
    await api.load(1)
    expect(api.periodes.value).toHaveLength(1)
    expect(libellePhase('a_venir')).toBe('À venir')
  })

  // #783 : la création d'une formation vit dans useCreationDeFormation (formationCreation783.test.js) ; la page
  // retient la formation créée une fois la liste relue.
  it('retient l id de la formation creee', async () => {
    listPrograms.mockResolvedValue({ data: [{ id: 12, titre: 'OHADA', version: 1 }], meta: { current_page: 1, last_page: 1 } })
    const api = useAdminTrainingSessions()
    await api.formationCreee({ id: 12, titre: 'OHADA', version: 1 })
    expect(api.programmeNouveauId.value).toBe(12)
  })
})

// #391 : piloter le cycle de vie. Le serveur reste l'autorité ; l'écran remplace la
// période par sa réponse, et recharge la liste quand l'état a changé ailleurs (409).
describe('useAdminTrainingSessions — transitions (#391)', () => {
  const BROUILLON = { id: 4, libelle: 'Promo', status: 'brouillon', phase: 'a_venir', starts_on: '2026-11-02', program_id: 1 }

  /** Erreur telle que l'intercepteur d'api.js la rejette (vrai normalizeError). */
  function erreurHttp(status) {
    const err = Object.assign(new Error(`HTTP ${status}`), { response: { status, data: { success: false, message: 'serveur' } } })
    err.userMessage = normalizeError(err).userMessage
    return err
  }

  async function chargee() {
    list.mockResolvedValue({ data: [{ ...BROUILLON }], meta: { current_page: 1, last_page: 1 } })
    const api = useAdminTrainingSessions()
    await api.load(1)
    list.mockClear()
    return api
  }

  beforeEach(() => {
    list.mockReset()
    transition.mockReset()
    confirmMock.mockReset()
    confirmMock.mockResolvedValue(true)
  })

  it('succès : la période est remplacée par la réponse du serveur, sans recharger', async () => {
    const api = await chargee()
    transition.mockResolvedValue({ success: true, message: 'Periode publiee.', data: { id: 4, libelle: 'Promo', status: 'publiee', phase: 'a_venir' } })
    expect(await api.transitionner(api.periodes.value[0], 'publier')).toBe(true)
    expect(transition).toHaveBeenCalledWith(4, 'publier')
    expect(api.periodes.value[0]).toMatchObject({ id: 4, status: 'publiee', starts_on: '2026-11-02' })
    // C43 (renversé, déclaré) : le texte du FRONT, jamais celui du serveur (« Periode publiee. »).
    expect(api.notice.value).toBe('Période mise à jour.')
    expect(list).not.toHaveBeenCalled()
  })

  it('409 (état changé ailleurs) : liste rechargée, PUIS le message dit l’actualisation', async () => {
    const api = await chargee()
    transition.mockRejectedValue(erreurHttp(409))
    list.mockResolvedValue({ data: [{ ...BROUILLON, status: 'annulee' }], meta: { current_page: 1, last_page: 1 } })
    expect(await api.transitionner(api.periodes.value[0], 'publier')).toBe(false)
    expect(api.error.value).toBe(`${ERROR_MESSAGES.conflict} ${ERROR_MESSAGES.listeActualisee}`)
    expect(list).toHaveBeenCalledTimes(1)
    expect(api.periodes.value[0].status).toBe('annulee')
  })

  // Revue #441 (A2) : si le rechargement ÉCHOUE, son erreur reste ; on n'affirme pas
  // une actualisation qui n'a pas eu lieu.
  it('409 puis rechargement en échec : l’erreur du rechargement n’est pas écrasée', async () => {
    const api = await chargee()
    transition.mockRejectedValue(erreurHttp(409))
    list.mockRejectedValue(erreurHttp(500))
    await api.transitionner(api.periodes.value[0], 'publier')
    expect(api.error.value).toBe(ERROR_MESSAGES.server)
    expect(api.error.value).not.toMatch(/actualis/i)
  })

  // Revue #441 (A1) : deux cartes en vol en même temps ; chacune garde ses boutons
  // désactivés tant que SA transition n'est pas finie.
  it('deux transitions en vol : chaque période reste occupée jusqu’à sa propre réponse', async () => {
    list.mockResolvedValue({ data: [{ ...BROUILLON }, { ...BROUILLON, id: 5, libelle: 'Autre' }], meta: { current_page: 1, last_page: 1 } })
    const api = useAdminTrainingSessions()
    await api.load(1)
    let finirA, finirB
    transition
      .mockReturnValueOnce(new Promise((r) => { finirA = r }))
      .mockReturnValueOnce(new Promise((r) => { finirB = r }))
    const a = api.transitionner(api.periodes.value[0], 'publier')
    const b = api.transitionner(api.periodes.value[1], 'publier')
    expect(api.estOccupee(4)).toBe(true)
    expect(api.estOccupee(5)).toBe(true)
    finirB({ success: true, message: 'ok', data: { id: 5, status: 'publiee', phase: 'a_venir' } })
    await b
    expect(api.estOccupee(5)).toBe(false)
    expect(api.estOccupee(4)).toBe(true)
    finirA({ success: true, message: 'ok', data: { id: 4, status: 'publiee', phase: 'a_venir' } })
    await a
    expect(api.estOccupee(4)).toBe(false)
  })

  it('403 : message forbidden, sans rechargement', async () => {
    const api = await chargee()
    transition.mockRejectedValue(erreurHttp(403))
    await api.transitionner(api.periodes.value[0], 'annuler')
    expect(api.error.value).toBe(ERROR_MESSAGES.forbidden)
    expect(list).not.toHaveBeenCalled()
  })

  // Revue #441 (B1) : sur une action IRRÉVERSIBLE, les deux boutons du dialogue doivent
  // se distinguer par leur texte, pas par leur seule couleur (WCAG 1.4.1).
  it.each([
    ['annuler', 'Annuler la période'],
    ['archiver', 'Archiver la période'],
  ])('%s : libellés explicites et DIFFÉRENTS dans le dialogue', async (action, attendu) => {
    const api = await chargee()
    confirmMock.mockResolvedValue(false)
    await api.transitionner(api.periodes.value[0], action)
    const options = confirmMock.mock.calls[0][0]
    expect(options.confirmLabel).toBe(attendu)
    expect(options.cancelLabel).toBe('Garder la période')
    expect(options.confirmLabel).not.toBe(options.cancelLabel)
  })

  it.each(['annuler', 'archiver'])('%s demande une confirmation ; un refus n’appelle pas le serveur', async (action) => {
    const api = await chargee()
    confirmMock.mockResolvedValue(false)
    expect(await api.transitionner(api.periodes.value[0], action)).toBe(false)
    expect(confirmMock).toHaveBeenCalledTimes(1)
    expect(confirmMock.mock.calls[0][0].message).toContain('irréversible')
    expect(transition).not.toHaveBeenCalled()
  })

  // #785 (D5), RENVERSÉ et déclaré : Clôturer se confirme désormais, avec sa conséquence (carteDeLaPeriode785).
  it.each(['publier'])('%s ne demande pas de confirmation', async (action) => {
    const api = await chargee()
    transition.mockResolvedValue({ success: true, message: 'ok', data: { id: 4, status: 'publiee', phase: 'a_venir' } })
    await api.transitionner(api.periodes.value[0], action)
    expect(confirmMock).not.toHaveBeenCalled()
  })
})

// C43 : une création dit le texte du FRONT, jamais celui du serveur (D0).
describe('useAdminTrainingSessions — textes de succès du front (C43)', () => {
  beforeEach(() => {
    list.mockReset()
    list.mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1 } })
    createProgram.mockReset()
    createPeriod.mockReset()
  })

  // #784 : la création vit dans useCreationDePeriode, qui dit le succès DANS sa section (periodeCreation784) ; la page
  // ne l'annonce plus en haut, elle place la période rendue en tête de sa liste.
  it('période créée : rien en haut de la page, la période rendue en tête et marquée', async () => {
    list.mockResolvedValue({ data: [{ id: 1, libelle: 'Promo' }], meta: { current_page: 1, last_page: 2 } })
    const api = useAdminTrainingSessions()
    await api.periodeCreee({ id: 5, libelle: 'Nouvelle promo' })
    expect(api.notice.value).toBe('')
    expect(api.periodes.value.map((p) => p.id)).toEqual([5, 1])
    expect(api.periodeNouvelleId.value).toBe(5)
    await api.load(1)
    expect(api.periodeNouvelleId.value).toBe(null)
  })
})

/**
 * #781 — après « Valider », l'écran dit si le lien est parti et à qui (remarque n° 4 du test de bout en bout du 12/12 :
 * « Le courriel est parti, mais sur l'écran admin je ne sais pas trop où j'en suis. Supprimer toute idée
 * d'ambiguïté. »).
 *
 * Mesuré sur origin/dev 6c5ec3e4 : le composable écrit un message FIGÉ (« Transmettez le lien ») et ignore
 * `activation_envoyee_a` et `activation_envoi` que la validation renvoie (lms#1620, lms#1882) ; l'encadré crie en rouge
 * « Copiez-le maintenant » et suppose une transmission à la main.
 *
 * Ce que ces tests tiennent (ARRÊT 1 validé) :
 * - D1 : l'encadré dit l'école ouverte, puis l'état RÉEL de l'envoi et l'adresse ; le lien n'est que de secours quand
 *   un courriel part ;
 * - D2 : un envoi « en file » est relu à +5, +10, +20 et +40 s, puis « Actualiser l'état » ;
 * - D4 : « Terminer » quand un courriel part, « J'ai transmis le lien » sinon ; le blocage expliqué sans jargon, sans
 *   « réémis » ;
 * - R3 : le focus va au titre de l'encadré ; l'état de l'envoi est dans une région `role="status"`.
 *
 * Ici, le composable ; l'encadré de la page est tenu par encadreValidation781.test.js. Le service est simulé.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/composables/useToast', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }))
vi.mock('@/composables/useConfirm', () => ({ useConfirm: () => ({ confirm: vi.fn(async () => true) }) }))
const list = vi.fn()
const traitees = vi.fn()
const validate = vi.fn()
const refuse = vi.fn()
vi.mock('@/services/schoolRequests', () => ({
  schoolRequestsService: {
    list: (...a) => list(...a),
    traitees: (...a) => traitees(...a),
    validate: (...a) => validate(...a),
    refuse: (...a) => refuse(...a),
  },
}))

import { useAdminSchoolRequests } from '@/composables/useAdminSchoolRequests'
import { LE, LIEN, demande, validee, pageValidees } from '../helpers/demandesOuverture781'

const ADRESSE = 'demandeur1@ecole.test'

beforeEach(() => {
  document.body.innerHTML = ''
  for (const f of [list, traitees, validate, refuse]) f.mockReset()
  traitees.mockResolvedValue({ success: true, data: [], meta: { current_page: 1, last_page: 1, total: 0 } })
})

afterEach(() => {
  vi.useRealTimers()
})

/** Seuls les minuteurs du suivi sont simulés : flushPromises garde setImmediate. */
const minuteursSimules = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

describe('#781 — le composable garde l’état RÉEL de l’envoi, pas un message figé (D1)', () => {
  function avecDemandes() {
    const api = useAdminSchoolRequests()
    api.demandes.value = [demande(1), demande(2)]
    api.total.value = 2
    return api
  }

  it('la validation garde l’école, l’adresse, l’état de l’envoi et le demandeur ; le lien reste le lien', async () => {
    validate.mockResolvedValue(validee(ADRESSE, 'en_file'))
    const api = avecDemandes()
    await api.valider(1, '')

    expect(api.validation.value).toEqual({
      id: 1,
      ecole: 'Institut Horizon',
      adresse: ADRESSE,
      envoi: { etat: 'en_file', le: null },
      demandeur: { nom: 'Demandeur 1', email: 'demandeur1@ecole.test' },
    })
    expect(api.lienActivation.value).toBe(LIEN)
    api.fermerLien()
  })

  it('sans nom d’établissement dans la réponse, l’école est celle de la demande', async () => {
    const reponse = validee(null, null)
    delete reponse.data.institution
    validate.mockResolvedValue(reponse)
    const api = avecDemandes()
    await api.valider(1, '')

    expect(api.validation.value.ecole).toBe('École 1')
    expect(api.validation.value.adresse).toBe(null)
  })

  it('« Terminer » efface la validation avec le lien', async () => {
    validate.mockResolvedValue(validee(ADRESSE, 'envoye', LE))
    const api = avecDemandes()
    await api.valider(1, '')
    api.fermerLien()

    expect(api.validation.value).toBe(null)
    expect(api.lienActivation.value).toBe('')
  })
})

describe('#781 — un envoi « en file » est relu, de façon bornée (D2)', () => {
  function avecDemandes() {
    const api = useAdminSchoolRequests()
    api.demandes.value = [demande(1), demande(2)]
    return api
  }

  it('relu à +5, +10, +20 et +40 s, puis plus rien : « Actualiser l’état » prend le relais', async () => {
    validate.mockResolvedValue(validee(ADRESSE, 'en_file'))
    traitees.mockResolvedValue(pageValidees('en_file'))
    minuteursSimules()
    const api = avecDemandes()
    await api.valider(1, '')

    await vi.advanceTimersByTimeAsync(4999)
    expect(traitees).toHaveBeenCalledTimes(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(traitees).toHaveBeenCalledTimes(1)
    expect(traitees).toHaveBeenLastCalledWith('validee', 1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(traitees).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(10000)
    expect(traitees).toHaveBeenCalledTimes(3)
    expect(api.suiviEpuise.value).toBe(false)
    await vi.advanceTimersByTimeAsync(20000)
    expect(traitees).toHaveBeenCalledTimes(4)
    expect(api.suiviEpuise.value).toBe(true)
    await vi.advanceTimersByTimeAsync(120000)
    expect(traitees).toHaveBeenCalledTimes(4)
    api.fermerLien()
  })

  it('le suivi s’arrête dès que l’envoi est achevé, et l’encadré lit le nouvel état', async () => {
    validate.mockResolvedValue(validee(ADRESSE, 'en_file'))
    traitees.mockResolvedValueOnce(pageValidees('en_file')).mockResolvedValue(pageValidees('envoye', LE))
    minuteursSimules()
    const api = avecDemandes()
    await api.valider(1, '')
    await vi.advanceTimersByTimeAsync(10000)

    expect(api.validation.value.envoi).toEqual({ etat: 'envoye', le: LE })
    await vi.advanceTimersByTimeAsync(120000)
    expect(traitees).toHaveBeenCalledTimes(2)
    expect(api.suiviEpuise.value).toBe(false)
    api.fermerLien()
  })

  it('aucun suivi quand rien n’est en file : envoi achevé, ou pas de courriel', async () => {
    minuteursSimules()
    for (const reponse of [validee(ADRESSE, 'envoye', LE), validee(ADRESSE, 'echec', LE), validee(null, null)]) {
      validate.mockResolvedValue(reponse)
      const api = avecDemandes()
      await api.valider(1, '')
      await vi.advanceTimersByTimeAsync(120000)
      api.fermerLien()
    }

    expect(traitees).not.toHaveBeenCalled()
  })

  it('fermer l’encadré arrête le suivi', async () => {
    validate.mockResolvedValue(validee(ADRESSE, 'en_file'))
    traitees.mockResolvedValue(pageValidees('en_file'))
    minuteursSimules()
    const api = avecDemandes()
    await api.valider(1, '')
    await vi.advanceTimersByTimeAsync(5000)
    api.fermerLien()
    await vi.advanceTimersByTimeAsync(120000)

    expect(traitees).toHaveBeenCalledTimes(1)
  })

  it('une relecture ratée, ou une demande absente de la page, garde le dernier état connu : jamais un état inventé', async () => {
    validate.mockResolvedValue(validee(ADRESSE, 'en_file'))
    traitees
      .mockRejectedValueOnce(new Error('HTTP 500'))
      .mockResolvedValueOnce({ success: true, data: [], meta: { current_page: 1, last_page: 3, total: 60 } })
      .mockResolvedValue(pageValidees('echec', LE))
    minuteursSimules()
    const api = avecDemandes()
    await api.valider(1, '')
    await vi.advanceTimersByTimeAsync(10000)

    expect(api.validation.value.envoi).toEqual({ etat: 'en_file', le: null })
    await vi.advanceTimersByTimeAsync(10000)
    expect(api.validation.value.envoi).toEqual({ etat: 'echec', le: LE })
    api.fermerLien()
  })

  it('« Actualiser l’état » relit une fois, à la demande', async () => {
    validate.mockResolvedValue(validee(ADRESSE, 'en_file'))
    traitees.mockResolvedValue(pageValidees('en_file'))
    minuteursSimules()
    const api = avecDemandes()
    await api.valider(1, '')
    await vi.advanceTimersByTimeAsync(40000)
    traitees.mockResolvedValue(pageValidees('envoye', LE))
    await api.actualiserLEnvoi()

    expect(traitees).toHaveBeenCalledTimes(5)
    expect(api.validation.value.envoi).toEqual({ etat: 'envoye', le: LE })
    api.fermerLien()
  })
})

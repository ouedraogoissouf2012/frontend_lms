/**
 * #781 (D5 de l'ARRÊT 1) — la validation suit les règles R1 à R4 de src/components/ui/README.md, comme le refus (#780).
 *
 * Mesuré sur origin/dev 6c5ec3e4 : le champ « Identifiant de l'école » ne dit pas sa règle (DecideSchoolRequestRequest.php:36,
 * `max:50|regex:/^[a-z0-9\-]+$/`), un identifiant hors règle part au serveur, et TOUT échec de la validation (422 sur
 * l'identifiant, 409, 503) s'écrit dans le bandeau de la page, loin de la carte.
 *
 * Ce que ces tests tiennent :
 * - R1 : la règle est affichée sous le champ ; « Valider » reste inactif et y renvoie ; aucun appel ne part ;
 * - R2 : un 422 sur `slug` s'écrit SOUS le champ de CETTE carte ; un autre échec dans l'alerte de la carte ;
 * - R4 : l'identifiant se juge comme le serveur le juge, une fois élagué.
 *
 * Le service est simulé ; le composable, les composants et le gabarit sont les vrais.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'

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

import AdminSchoolRequests from '@/views/admin/AdminSchoolRequests.vue'
import { useAdminSchoolRequests, defautDeLIdentifiant, REGLE_IDENTIFIANT } from '@/composables/useAdminSchoolRequests'
import { demande, page, monterLaPage, carte, bouton } from '../helpers/demandesOuverture781'

const TROP_DE_SIGNES = "L'identifiant ne prend que des lettres minuscules sans accent, des chiffres et des tirets."
const TROP_LONG = "L'identifiant ne doit pas dépasser 50 caractères."
const PRIS = 'Cet identifiant est déjà utilisé par un autre établissement.'
const rejet422 = (fieldErrors) => Object.assign(new Error('HTTP 422'), { userMessage: 'agrégé', fieldErrors })
const rejet409 = () => Object.assign(new Error('HTTP 409'), { userMessage: 'Demande déjà tranchée.', fieldErrors: null })

beforeEach(() => {
  document.body.innerHTML = ''
  for (const f of [list, traitees, validate, refuse]) f.mockReset()
  traitees.mockResolvedValue(page([]))
})

describe('#781 — la règle de l’identifiant, celle du serveur (R1, R4)', () => {
  it('la règle affichée est celle de DecideSchoolRequestRequest.php:36', () => {
    expect(REGLE_IDENTIFIANT).toBe('Lettres minuscules, chiffres et tirets ; 50 caractères au plus.')
  })

  it('vide, ou fait de blancs : rien à redire, le serveur tire l’identifiant du nom de l’école', () => {
    expect(defautDeLIdentifiant('')).toBe('')
    expect(defautDeLIdentifiant('   ')).toBe('')
    expect(defautDeLIdentifiant(undefined)).toBe('')
  })

  it('des minuscules, des chiffres et des tirets passent, une fois élagués comme au serveur', () => {
    expect(defautDeLIdentifiant('institut-horizon-2026')).toBe('')
    expect(defautDeLIdentifiant('  institut-horizon  ')).toBe('')
    expect(defautDeLIdentifiant('a'.repeat(50))).toBe('')
  })

  it('une majuscule, un accent, une espace intérieure ou un souligné ne passent pas', () => {
    for (const slug of ['Institut', 'école', 'institut horizon', 'institut_horizon']) {
      expect(defautDeLIdentifiant(slug)).toBe(TROP_DE_SIGNES)
    }
  })

  it('au-delà de 50 caractères, c’est la longueur qui est dite', () => {
    expect(defautDeLIdentifiant('a'.repeat(51))).toBe(TROP_LONG)
  })
})

describe('#781 — le composable garde la validation AVANT tout appel, et range ses échecs (R1, R2)', () => {
  function avecDemandes() {
    const api = useAdminSchoolRequests()
    api.demandes.value = [demande(1), demande(2)]
    api.total.value = 2
    return api
  }

  it('un identifiant hors règle ne part pas, et ce qui ne va pas est rangé sous le champ de CETTE demande', async () => {
    const api = avecDemandes()

    expect(await api.valider(1, 'Institut Horizon')).toBe(false)
    expect(validate).not.toHaveBeenCalled()
    expect(api.erreursValidation.value).toEqual({ id: 1, slug: TROP_DE_SIGNES, general: '' })
    expect(api.demandes.value.map((d) => d.id)).toEqual([1, 2])
  })

  it('un 422 sur `slug` va sous le champ ; le bandeau de la page reste vide', async () => {
    validate.mockRejectedValue(rejet422({ slug: [PRIS] }))
    const api = avecDemandes()
    await api.valider(1, 'ecole-1')

    expect(api.erreursValidation.value).toEqual({ id: 1, slug: PRIS, general: '' })
    expect(api.error.value).toBe('')
  })

  it('un autre échec (409, panne) va dans l’alerte de la carte ; le bandeau de la page reste vide', async () => {
    validate.mockRejectedValue(rejet409())
    const api = avecDemandes()
    await api.valider(2, '')

    expect(api.erreursValidation.value).toEqual({ id: 2, slug: '', general: 'Demande déjà tranchée.' })
    expect(api.error.value).toBe('')
  })

  it('une nouvelle tentative efface l’échec d’avant', async () => {
    validate.mockRejectedValueOnce(rejet409()).mockResolvedValue({
      success: true,
      data: { institution: { id: 9, name: 'École 1' }, activation_url: 'http://x/activation/J', activation_envoyee_a: null, activation_envoi: { etat: null, le: null } },
    })
    const api = avecDemandes()
    await api.valider(1, '')
    await api.valider(1, '')

    expect(api.erreursValidation.value).toEqual({ id: null, slug: '', general: '' })
    api.fermerLien()
  })
})

async function monter() {
  list.mockResolvedValue(page([demande(1), demande(2)]))
  return monterLaPage(AdminSchoolRequests)
}

describe('#781 — la carte : l’identifiant dit sa règle, et ses erreurs s’écrivent chez elle (R1, R2)', () => {
  it('la règle est affichée sous le champ, reliée à la saisie', async () => {
    const w = await monter()
    const champ = carte(w, 1).find('input')
    const regle = carte(w, 1).find(`#${champ.attributes('id')}-regle`)

    expect(regle.text()).toBe(REGLE_IDENTIFIANT)
    expect(champ.attributes('aria-describedby').split(' ')).toContain(regle.attributes('id'))
    w.unmount()
  })

  it('hors règle, « Valider » est inactif, renvoie à la règle, et un clic n’envoie rien', async () => {
    const w = await monter()
    const champ = carte(w, 1).find('input')
    await champ.setValue('Institut Horizon')
    const valider = bouton(carte(w, 1), 'Valider')

    expect(valider.attributes('aria-disabled')).toBe('true')
    // (b) de la supervision : le bouton renvoie au défaut précis, puis à la règle.
    expect(valider.attributes('aria-describedby')).toBe(`${champ.attributes('id')}-erreur ${champ.attributes('id')}-regle`)
    await valider.trigger('click')
    await flushPromises()
    expect(validate).not.toHaveBeenCalled()
    expect(bouton(carte(w, 2), 'Valider').attributes('aria-disabled')).toBe('false')
    w.unmount()
  })

  // (b) de la supervision : un « Valider » inactif sans raison visible est l'ambiguïté refusée. Le défaut PRÉCIS
  // s'écrit sous le champ dès que la saisie est non vide et hors règle, sans attendre un clic.
  it('hors règle, le défaut précis s’écrit sous le champ en direct, et s’efface quand la saisie redevient juste', async () => {
    const w = await monter()
    const champ = carte(w, 1).find('input')
    const erreur = () => carte(w, 1).find(`#${champ.attributes('id')}-erreur`)

    await champ.setValue('Institut Horizon')
    expect(erreur().text()).toBe(TROP_DE_SIGNES)
    expect(champ.attributes('aria-invalid')).toBe('true')

    await champ.setValue('x'.repeat(51))
    expect(erreur().text()).toBe(TROP_LONG)

    await champ.setValue('institut-horizon')
    expect(erreur().text()).toBe('')
    expect(champ.attributes('aria-invalid')).toBe('false')

    await champ.setValue('')
    expect(erreur().text()).toBe('')
    expect(validate).not.toHaveBeenCalled()
    expect(carte(w, 2).find('input').attributes('aria-invalid')).toBe('false')
    w.unmount()
  })

  it('le défaut de la saisie en cours passe avant une erreur du serveur devenue ancienne', async () => {
    validate.mockRejectedValue(rejet422({ slug: [PRIS] }))
    const w = await monter()
    await bouton(carte(w, 1), 'Valider').trigger('click')
    await flushPromises()
    const champ = carte(w, 1).find('input')
    await champ.setValue('Pris Ailleurs')

    expect(carte(w, 1).find(`#${champ.attributes('id')}-erreur`).text()).toBe(TROP_DE_SIGNES)
    w.unmount()
  })

  it('un 422 sur l’identifiant s’écrit sous le champ de cette carte, relié, et le focus y revient', async () => {
    validate.mockRejectedValue(rejet422({ slug: [PRIS] }))
    const w = await monter()
    await bouton(carte(w, 1), 'Valider').trigger('click')
    await flushPromises()
    const champ = carte(w, 1).find('input')
    const erreur = carte(w, 1).find(`#${champ.attributes('id')}-erreur`)

    expect(erreur.text()).toBe(PRIS)
    expect(champ.attributes('aria-invalid')).toBe('true')
    expect(champ.attributes('aria-describedby').split(' ')).toContain(erreur.attributes('id'))
    expect(document.activeElement).toBe(champ.element)
    expect(carte(w, 1).find('[role="alert"]').text()).toBe('')
    expect(w.find('.annonce[role="alert"]').text()).toBe('')
    expect(carte(w, 2).find('input').attributes('aria-invalid')).toBe('false')
    w.unmount()
  })

  it('un autre échec s’écrit dans l’alerte de la carte, pas dans le bandeau de la page', async () => {
    validate.mockRejectedValue(rejet409())
    const w = await monter()
    await bouton(carte(w, 1), 'Valider').trigger('click')
    await flushPromises()

    expect(carte(w, 1).find('[role="alert"]').text()).toBe('Demande déjà tranchée.')
    expect(carte(w, 2).find('[role="alert"]').text()).toBe('')
    expect(w.find('.annonce[role="alert"]').text()).toBe('')
    w.unmount()
  })
})

/**
 * #781 — une section « Demandes traitées » : savoir où l'on en est APRÈS la décision (remarque n° 4 du test de bout en
 * bout du 12/12). Mesuré sur origin/dev 6c5ec3e4 : une demande validée ou refusée disparaît de l'écran, et l'état de
 * l'envoi de son lien avec elle.
 *
 * Ce que ces tests tiennent (D3 de l'ARRÊT 1) :
 * - un sélecteur « Validées | Refusées », un statut par lecture : c'est le contrat paginé du serveur (lms#1882) ;
 * - une ligne dit l'école, le demandeur, la décision et sa date ; une validée, l'état de l'envoi ; une refusée, le motif ;
 * - AUCUNE adresse sur les lignes : le serveur ne l'expose pas, et la déduire du courriel du demandeur pourrait devenir
 *   faux ;
 * - après une décision, la section relit ce qu'elle montre.
 *
 * Le service est simulé ; les composables, les composants et le gabarit sont les vrais.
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
import { useDemandesTraitees } from '@/composables/useDemandesTraitees'
import { LE, DATE, demande, page, monterLaPage, bouton } from '../helpers/demandesOuverture781'

const VALIDEES = [
  demande(11, { statut: 'validee', decide_le: LE, activation_envoi: { etat: 'envoye', le: LE } }),
  demande(12, { statut: 'validee', decide_le: LE, activation_envoi: { etat: null, le: null } }),
]
const REFUSEES = [demande(21, { statut: 'refusee', decide_le: LE, motif_refus: 'Dossier incomplet pour ouvrir.' })]

const parStatut = async (statut) => page(statut === 'validee' ? VALIDEES : REFUSEES)

beforeEach(() => {
  document.body.innerHTML = ''
  for (const f of [list, traitees, validate, refuse]) f.mockReset()
})

describe('#781 — useDemandesTraitees : un statut par lecture, comme le serveur les sert', () => {
  it('lit les validées d’abord, page 1', async () => {
    traitees.mockImplementation(parStatut)
    const t = useDemandesTraitees()
    await t.charger()

    expect(traitees).toHaveBeenCalledWith('validee', 1)
    expect(t.statut.value).toBe('validee')
    expect(t.lignes.value.map((d) => d.id)).toEqual([11, 12])
  })

  it('choisir « refusee » relit, page 1', async () => {
    traitees.mockImplementation(parStatut)
    const t = useDemandesTraitees()
    await t.charger(2)
    await t.choisir('refusee')

    expect(traitees).toHaveBeenLastCalledWith('refusee', 1)
    expect(t.lignes.value.map((d) => d.id)).toEqual([21])
  })

  it('une réponse arrivée APRÈS un changement de statut est ignorée : jamais des validées sous « Refusées »', async () => {
    let rendreLesValidees
    traitees
      .mockImplementationOnce(() => new Promise((r) => { rendreLesValidees = () => r(page(VALIDEES)) }))
      .mockImplementation(parStatut)
    const t = useDemandesTraitees()
    const premiere = t.charger()
    await t.choisir('refusee')
    rendreLesValidees()
    await premiere

    expect(t.statut.value).toBe('refusee')
    expect(t.lignes.value.map((d) => d.id)).toEqual([21])
  })

  it('un échec se dit, et ne laisse pas les lignes d’un autre statut', async () => {
    traitees.mockImplementation(parStatut)
    const t = useDemandesTraitees()
    await t.charger()
    traitees.mockRejectedValue(Object.assign(new Error('HTTP 500'), { userMessage: 'Le serveur ne répond pas.' }))
    await t.choisir('refusee')

    expect(t.error.value).toBe('Le serveur ne répond pas.')
    expect(t.lignes.value).toEqual([])
  })

  it('la pagination suit le serveur', async () => {
    traitees.mockResolvedValue(page(VALIDEES, { current_page: 2, last_page: 4, total: 80 }))
    const t = useDemandesTraitees()
    await t.charger(2)

    expect(traitees).toHaveBeenCalledWith('validee', 2)
    expect(t.page.value).toBe(2)
    expect(t.lastPage.value).toBe(4)
  })
})

async function monter() {
  list.mockResolvedValue(page([demande(1), demande(2)]))
  traitees.mockImplementation(parStatut)
  return monterLaPage(AdminSchoolRequests)
}

const section = (w) => w.find('section.traitees')
const ligne = (w, nom) => section(w).findAll('li.traitee').find((l) => l.text().includes(nom))

describe('#781 — la section « Demandes traitées » de la page (D3)', () => {
  it('est titrée, et montre d’abord les validées, sélecteur à l’appui', async () => {
    const w = await monter()

    expect(section(w).find('h2').text()).toBe('Demandes traitées')
    expect(bouton(section(w), 'Validées').attributes('aria-pressed')).toBe('true')
    expect(bouton(section(w), 'Refusées').attributes('aria-pressed')).toBe('false')
    expect(section(w).findAll('li.traitee')).toHaveLength(2)
    w.unmount()
  })

  it('une validée dit la décision, sa date, et l’état de l’envoi — sans adresse', async () => {
    const w = await monter()
    const envoyee = ligne(w, 'École 11')
    const aLaMain = ligne(w, 'École 12')

    expect(envoyee.text()).toContain('Demandeur 11')
    expect(envoyee.text()).toContain(`Validée le ${DATE}`)
    expect(envoyee.find('.traitee__detail').text()).toBe(`Lien d'activation : envoyé le ${DATE}`)
    expect(aLaMain.find('.traitee__detail').text()).toBe("Lien d'activation : pas de courriel, lien remis à la main")
    for (const l of [envoyee, aLaMain]) expect(l.text()).not.toMatch(/@/)
    w.unmount()
  })

  it('« Refusées » montre la décision, sa date et le motif, et rien de l’envoi', async () => {
    const w = await monter()
    await bouton(section(w), 'Refusées').trigger('click')
    await flushPromises()
    const refusee = ligne(w, 'École 21')

    expect(bouton(section(w), 'Refusées').attributes('aria-pressed')).toBe('true')
    expect(refusee.text()).toContain(`Refusée le ${DATE}`)
    expect(refusee.text()).toContain('Dossier incomplet pour ouvrir.')
    expect(refusee.text()).not.toMatch(/Envoyé|courriel/)
    w.unmount()
  })

  it('vide, elle le dit selon le statut', async () => {
    const w = await monter()
    traitees.mockResolvedValue(page([]))
    await bouton(section(w), 'Refusées').trigger('click')
    await flushPromises()

    expect(section(w).text()).toContain('Aucune demande refusée pour l’instant.')
    w.unmount()
  })

  it('un échec de lecture se dit DANS la section, pas dans le bandeau de la page', async () => {
    const w = await monter()
    traitees.mockRejectedValue(Object.assign(new Error('HTTP 500'), { userMessage: 'Le serveur ne répond pas.' }))
    await bouton(section(w), 'Refusées').trigger('click')
    await flushPromises()

    expect(section(w).find('[role="alert"]').text()).toBe('Le serveur ne répond pas.')
    expect(w.find('.annonce[role="alert"]').text()).toBe('')
    w.unmount()
  })

  it('après un refus, la section relit ce qu’elle montre', async () => {
    refuse.mockResolvedValue({ success: true })
    const w = await monter()
    await bouton(section(w), 'Refusées').trigger('click')
    await flushPromises()
    traitees.mockClear()
    await bouton(w.findAll('article.demande').find((a) => a.find('h2').text() === 'École 1'), 'Refuser').trigger('click')
    await flushPromises()
    const fenetre = w.find('[role="dialog"]')
    await fenetre.find('textarea').setValue('Dossier incomplet pour ouvrir.')
    await bouton(fenetre, 'Refuser la demande').trigger('click')
    await flushPromises()

    expect(traitees).toHaveBeenCalledWith('refusee', 1)
    w.unmount()
  })

  it('après une validation, la section relit ce qu’elle montre', async () => {
    validate.mockResolvedValue({
      success: true,
      data: { institution: { id: 9, name: 'École 1' }, activation_url: 'http://127.0.0.1:4173/activation/X', activation_envoyee_a: null, activation_envoi: { etat: null, le: null } },
    })
    const w = await monter()
    traitees.mockClear()
    await bouton(w.findAll('article.demande').find((a) => a.find('h2').text() === 'École 1'), 'Valider').trigger('click')
    await flushPromises()

    expect(traitees).toHaveBeenCalledWith('validee', 1)
    w.unmount()
  })
})

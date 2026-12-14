/**
 * #784 (D5 de l'ARRÊT 1, la modification INCLUSE) — modifier une période suit la même règle des dates que la créer,
 * avec le même module (utils/ordreDesDates) : la règle affichée, le défaut sous le champ fautif en direct, la borne du
 * calendrier, « Enregistrer » inactif avec sa raison, et RIEN ne part. Avant : seul le 422 du serveur le disait.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const modifier = vi.fn()
vi.mock('@/services/trainingSessions', () => ({ trainingSessionsService: { modifier: (...a) => modifier(...a) } }))

import PeriodeModification from '@/components/admin/PeriodeModification.vue'
import { REGLE_DES_DATES } from '@/utils/ordreDesDates'

const periode = (extra = {}) => ({
  id: 5, libelle: 'Année 2026-2027', status: 'brouillon', phase: 'a_venir', en_cours: false, program_id: 1,
  enrollment_opens_at: null, enrollment_closes_at: '2026-12-20', starts_on: '2027-01-04', ends_on: '2027-06-30',
  certificate_available_at: null, ...extra,
})

let w
async function ouvrir(p = periode()) {
  w = mount(PeriodeModification, { props: { periode: p }, attachTo: document.body })
  await w.find('button.modif-ouvrir').trigger('click')
  return w
}
const champ = (cle) => w.find(`input[id$="-${cle}"]`)
const enregistrer = () => w.findAll('button').find((b) => b.text().trim() === 'Enregistrer')

beforeEach(() => {
  document.body.innerHTML = ''
  modifier.mockReset()
})
afterEach(() => w?.unmount())

describe('#784 — modifier une période : la même règle des dates, avant l’envoi', () => {
  it('la règle des dates est affichée dans le formulaire', async () => {
    await ouvrir()
    expect(w.find('.modif-regle-dates').text()).toBe(REGLE_DES_DATES)
  })

  it('un début avant la clôture : le défaut sous « Début », la borne, « Enregistrer » inactif, rien ne part', async () => {
    await ouvrir()
    await champ('starts_on').setValue('2026-12-01')

    const debut = champ('starts_on')
    expect(debut.attributes('aria-invalid')).toBe('true')
    expect(w.find(`#${debut.attributes('id')}-erreur`).text()).toBe('Le début des cours ne peut pas précéder la clôture des inscriptions.')
    expect(debut.attributes('min')).toBe('2026-12-20')
    expect(enregistrer().attributes('aria-disabled')).toBe('true')
    expect(w.find(`#${enregistrer().attributes('aria-describedby')}`).text()).toBe('Pour enregistrer : corrigez l\'ordre des dates.')

    await w.find('form').trigger('submit')
    await flushPromises()
    expect(modifier).not.toHaveBeenCalled()
  })

  it('dans l’ordre : rien n’est dit, « Enregistrer » actif, et la modification part', async () => {
    modifier.mockResolvedValue({ success: true, data: periode({ starts_on: '2027-01-05' }) })
    await ouvrir()
    await champ('starts_on').setValue('2027-01-05')

    expect(champ('starts_on').attributes('aria-invalid')).toBe('false')
    expect(enregistrer().attributes('aria-disabled')).toBe('false')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(modifier).toHaveBeenCalledTimes(1)
  })

  it('le défaut de la saisie en cours passe avant un 422 rendu sur une saisie d’avant', async () => {
    modifier.mockRejectedValue(Object.assign(new Error('HTTP 422'), {
      response: { status: 422, data: { errors: { starts_on: ['Refus du serveur.'] } } },
      fieldErrors: { starts_on: ['Refus du serveur.'] },
    }))
    await ouvrir()
    await w.find('form').trigger('submit')
    await flushPromises()
    await champ('starts_on').setValue('2026-12-01')

    expect(w.find(`#${champ('starts_on').attributes('id')}-erreur`).text()).toBe('Le début des cours ne peut pas précéder la clôture des inscriptions.')
  })
})

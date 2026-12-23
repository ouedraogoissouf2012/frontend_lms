/**
 * #785 (D1 de l'ARRÊT 1) — chaque date dit de quoi elle parle, au formulaire de création, à la modification et dans
 * la règle : une seule source (utils/ordreDesDates, depuis #820).
 *
 * L'issue écrivait « Mise à disposition du certificat » ; #820 (D4) a fixé « attestation » partout, avec son aide
 * (« rien ne s'ouvre automatiquement à cette date ») : on garde « attestation ».
 */
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

vi.mock('@/services/trainingSessions', () => ({ trainingSessionsService: { modifier: vi.fn() } }))

import PeriodeCreation from '@/components/admin/sessions/PeriodeCreation.vue'
import PeriodeModification from '@/components/admin/PeriodeModification.vue'
import { DATES_DE_PERIODE, REGLE_DES_DATES, defautsDesDates } from '@/utils/ordreDesDates'
import { descriptionStatut } from '@/composables/useAdminTrainingSessions'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { AIDES_TRANSITION, raisonBlocage } from '@/constants/trainingSessionTransitions'

const LIBELLES = [
  ['enrollment_opens_at', 'Ouverture des inscriptions'],
  ['enrollment_closes_at', 'Clôture des inscriptions'],
  ['starts_on', 'Début des cours'],
  ['ends_on', 'Fin des cours'],
  ['certificate_available_at', 'Mise à disposition de l\'attestation'],
]

describe('#785 — la source unique des libellés', () => {
  it('« Début » et « Fin » disent « des cours » ; l’attestation dit sa mise à disposition', () => {
    expect(DATES_DE_PERIODE.map(([cle, libelle]) => [cle, libelle])).toEqual(LIBELLES)
  })

  it('la règle affichée nomme les mêmes dates', () => {
    expect(REGLE_DES_DATES).toBe('Les dates se suivent dans cet ordre : ouverture des inscriptions, clôture des inscriptions, '
      + 'début des cours, fin des cours, attestation. Une date peut rester vide ; deux dates peuvent tomber le même jour.')
  })

  it.each([
    [{ enrollment_closes_at: '2027-01-31', starts_on: '2026-12-12' }, 'starts_on', 'Le début des cours ne peut pas précéder la clôture des inscriptions.'],
    [{ starts_on: '2027-02-01', ends_on: '2027-01-01' }, 'ends_on', 'La fin des cours ne peut pas précéder le début des cours.'],
    [{ ends_on: '2027-06-30', certificate_available_at: '2027-06-01' }, 'certificate_available_at', 'L\'attestation ne peut pas précéder la fin des cours.'],
  ])('le défaut sous le champ nomme les dates : %o', (valeurs, cle, attendu) => {
    expect(defautsDesDates(valeurs)[cle]).toBe(attendu)
  })
})

describe('#785 — aucun autre texte de l’écran ne dit « début » ou « fin » sans dire de quoi', () => {
  // Relevé sur les captures de l'APRÈS (49315660383) : la description du brouillon disait encore « une date de début ».
  const NU = /\b(début|fin)\b(?! des cours)/i
  it.each([
    ['la description du brouillon', () => descriptionStatut('brouillon')],
    ['le refus d’une période publiée sans début', () => ERROR_MESSAGES.periodePublieeSansDebut],
    ['l’aide de Publier', () => AIDES_TRANSITION.publier],
    ['la raison de Publier désactivé', () => raisonBlocage({ status: 'brouillon', starts_on: null }, 'publier')],
  ])('%s', (_, texte) => {
    expect(texte()).toBeTruthy()
    expect(texte()).not.toMatch(NU)
  })
})

describe('#785 — les formulaires les affichent', () => {
  it('à la création d’une période', () => {
    const w = mount(PeriodeCreation)
    for (const [cle, libelle] of LIBELLES) expect(w.find(`label[for="${cle}"]`).text()).toBe(libelle)
    w.unmount()
  })

  it('à la modification d’une période', async () => {
    const w = mount(PeriodeModification, { props: { periode: { id: 5, libelle: 'P', status: 'brouillon', starts_on: null } } })
    await w.find('button.modif-ouvrir').trigger('click')
    const etiquettes = w.findAll('label').map((l) => l.text())
    for (const [, libelle] of LIBELLES) expect(etiquettes).toContain(libelle)
    w.unmount()
  })
})

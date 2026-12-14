/**
 * #784 (D5 de l'ARRÊT 1) — l'ordre des cinq dates d'une période, jugé AVANT l'envoi comme le serveur le juge
 * (DatesOrdonneesDeLaPeriode.php, ADR-711-04) : chaque date est comparée à la PRÉCÉDENTE RENSEIGNÉE, l'égalité est
 * permise, une date vide est ignorée. Le serveur rend chaque date en `YYYY-MM-DD` (PeriodeEnVue, toDateString) :
 * l'ordre de ces chaînes est celui des jours.
 *
 * Mesuré au 12/12 : trois 422 en production, sans un mot près du formulaire ; la règle n'était écrite nulle part.
 */
import { describe, it, expect } from 'vitest'
import { DATES_DE_PERIODE, REGLE_DES_DATES, borneMin, defautsDesDates } from '@/utils/ordreDesDates'

const vide = () => Object.fromEntries(DATES_DE_PERIODE.map(([cle]) => [cle, '']))

describe('#784 — les cinq dates, une seule source pour créer et modifier', () => {
  // #785 (D1) : « Début » et « Fin » disent « des cours », l'attestation sa mise à disposition (libellés mis à jour).
  it('l’ordre et les libellés sont ceux de la modification, « attestation » compris', () => {
    expect(DATES_DE_PERIODE).toEqual([
      ['enrollment_opens_at', 'Ouverture des inscriptions'],
      ['enrollment_closes_at', 'Clôture des inscriptions'],
      ['starts_on', 'Début des cours'],
      ['ends_on', 'Fin des cours'],
      ['certificate_available_at', "Mise à disposition de l'attestation"],
    ])
  })

  it('la règle affichée dit l’ordre, la date vide et le même jour', () => {
    expect(REGLE_DES_DATES).toBe(
      'Les dates se suivent dans cet ordre : ouverture des inscriptions, clôture des inscriptions, début des cours, fin des cours, attestation. '
      + 'Une date peut rester vide ; deux dates peuvent tomber le même jour.',
    )
  })
})

describe('#784 — defautsDesDates : ce qui ne va pas, sous le champ fautif', () => {
  it('rien de renseigné, ou des dates dans l’ordre : aucun défaut', () => {
    expect(defautsDesDates(vide())).toEqual({})
    expect(defautsDesDates({
      enrollment_opens_at: '2026-12-01', enrollment_closes_at: '2026-12-20', starts_on: '2027-01-05', ends_on: '2027-06-30',
      certificate_available_at: '2027-07-15',
    })).toEqual({})
  })

  it('le même jour est permis (after_or_equal)', () => {
    expect(defautsDesDates({ ...vide(), enrollment_closes_at: '2027-01-05', starts_on: '2027-01-05' })).toEqual({})
  })

  it('la saisie du 12/12 : une clôture après le début, le défaut va sous le début', () => {
    expect(defautsDesDates({ ...vide(), enrollment_closes_at: '2027-01-31', starts_on: '2026-12-12' }))
      .toEqual({ starts_on: 'Le début des cours ne peut pas précéder la clôture des inscriptions.' })
  })

  it('une date vide est sautée : la suivante se compare à la PRÉCÉDENTE RENSEIGNÉE', () => {
    // Comparer à la seule voisine laisserait passer `opens > starts` dès que `closes` est vide.
    expect(defautsDesDates({ ...vide(), enrollment_opens_at: '2027-02-01', starts_on: '2027-01-10' }))
      .toEqual({ starts_on: 'Le début des cours ne peut pas précéder l\'ouverture des inscriptions.' })
  })

  it('plusieurs défauts : chacun sous son champ, chacun nommant la date qu’il précède', () => {
    expect(defautsDesDates({
      enrollment_opens_at: '2027-03-01', enrollment_closes_at: '2027-02-01', starts_on: '', ends_on: '2027-01-01',
      certificate_available_at: '2026-12-01',
    })).toEqual({
      enrollment_closes_at: 'La clôture des inscriptions ne peut pas précéder l\'ouverture des inscriptions.',
      ends_on: 'La fin des cours ne peut pas précéder la clôture des inscriptions.',
      certificate_available_at: 'L\'attestation ne peut pas précéder la fin des cours.',
    })
  })

  it('une valeur absente ou nulle (la période relue du serveur) vaut une date vide', () => {
    expect(defautsDesDates({ starts_on: '2027-01-10', ends_on: null })).toEqual({})
  })
})

describe('#784 — borneMin : le calendrier d’un champ commence à la date précédente renseignée', () => {
  it('la première date, ou rien avant : pas de borne', () => {
    expect(borneMin(vide(), 'enrollment_opens_at')).toBe('')
    expect(borneMin(vide(), 'ends_on')).toBe('')
  })

  it('la borne saute les dates vides', () => {
    expect(borneMin({ ...vide(), enrollment_opens_at: '2027-01-02' }, 'ends_on')).toBe('2027-01-02')
    expect(borneMin({ ...vide(), enrollment_opens_at: '2027-01-02', starts_on: '2027-02-01' }, 'ends_on')).toBe('2027-02-01')
  })
})

/**
 * #784 (D4 de l'ARRÊT 1) — le tarif d'une période : expliqué à la saisie, choisi dans une liste de devises, et REVU sur
 * la carte (« ce qui se saisit doit se revoir », supervision). Le serveur garde un entier en plus petite unité
 * (StoreTrainingSessionRequest:61) et une devise de trois lettres, sans liste ni défaut (`devise` nullable) : seules
 * XOF et XAF sont proposées, deux devises sans centimes, où « le montant = l'unité » reste vrai.
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { AIDE_TARIF, DEVISES, DEVISE_PAR_DEFAUT, tarifDeLaPeriode } from '@/utils/tarifDeLaPeriode'
import TrainingPeriodCard from '@/components/admin/TrainingPeriodCard.vue'

/** Les espaces de groupement (U+202F chez Intl) lus comme des espaces simples. */
const plat = (texte) => texte.replace(/\s/g, ' ')

describe('#784 — la saisie du tarif', () => {
  it('l’aide dit le montant, la monnaie et le vide, sans promettre la gratuité', () => {
    expect(AIDE_TARIF).toBe('Montant demandé à l\'élève pour cette période, en FCFA. Laissez vide si aucun montant n\'est demandé.')
    expect(AIDE_TARIF).not.toMatch(/gratuit/i)
  })

  it('deux devises, XOF par défaut, chacune nommée en clair', () => {
    expect(DEVISES).toEqual([
      { code: 'XOF', libelle: 'FCFA, zone UEMOA (XOF)' },
      { code: 'XAF', libelle: 'FCFA, zone CEMAC (XAF)' },
    ])
    expect(DEVISE_PAR_DEFAUT).toBe('XOF')
  })
})

describe('#784 — tarifDeLaPeriode : ce que la carte en dit', () => {
  it('sans tarif : rien (jamais « 0 », jamais « gratuit »)', () => {
    expect(tarifDeLaPeriode({ tarif: null, devise: 'XOF' })).toBe('')
    expect(tarifDeLaPeriode({})).toBe('')
  })

  it('XOF ou XAF : le montant groupé, en FCFA, et le code', () => {
    expect(plat(tarifDeLaPeriode({ tarif: 150000, devise: 'XOF' }))).toBe('Tarif : 150 000 FCFA (XOF)')
    expect(plat(tarifDeLaPeriode({ tarif: 0, devise: 'XAF' }))).toBe('Tarif : 0 FCFA (XAF)')
  })

  it('une autre devise (saisie d’avant #784) : le montant brut, l’unité dite, rien de converti', () => {
    expect(plat(tarifDeLaPeriode({ tarif: 1500, devise: 'EUR' }))).toBe('Tarif : 1 500 (EUR, en plus petite unité)')
  })

  it('un tarif sans devise : il est dit, la devise manquante aussi', () => {
    expect(plat(tarifDeLaPeriode({ tarif: 25000, devise: null }))).toBe('Tarif : 25 000 (devise non renseignée)')
  })
})

describe('#784 — la carte de période affiche le tarif quand il est renseigné', () => {
  const periode = (extra) => ({ id: 4, libelle: 'Promo', status: 'brouillon', phase: 'a_venir', program_id: 1, starts_on: null, ends_on: null, ...extra })

  it('avec un tarif : la ligne est là', () => {
    const w = mount(TrainingPeriodCard, { props: { periode: periode({ tarif: 150000, devise: 'XOF' }) } })
    expect(plat(w.find('.period-tarif').text())).toBe('Tarif : 150 000 FCFA (XOF)')
  })

  it('sans tarif : aucune ligne', () => {
    const w = mount(TrainingPeriodCard, { props: { periode: periode({ tarif: null, devise: null }) } })
    expect(w.find('.period-tarif').exists()).toBe(false)
  })
})

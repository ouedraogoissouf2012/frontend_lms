/**
 * #785 (remarque n° 7 du test du 12/12) — « « Début », « Fin » : début et fin de quoi ? On doit le deviner ? »
 *
 * La carte affichait « 2027-02-01 → — » (capture periode_vue_clair_grand de #820) : un format technique, sans libellé,
 * sans les inscriptions ni l'attestation. Attendu (ARRÊT 1, D2) : des lignes libellées, en français :
 * « Inscriptions : du 12 au 13 décembre 2026 », « Cours : du 14 décembre 2026 au 30 juin 2027 »,
 * « Attestation : 30 juillet 2027 ».
 *
 * Le serveur rend chaque date en `YYYY-MM-DD` (PeriodeEnVue, toDateString). `new Date('2027-02-01')` la lit en UTC :
 * à l'ouest de Greenwich, elle affiche la VEILLE. Le module lit la date par ses parties ; le test le fige en fuseau
 * négatif, après avoir vu le piège mordre.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { dateLisible, intervalleLisible, lignesDesDates } from '@/utils/datesDeLaPeriode'

describe('dateLisible — une date du serveur, en français', () => {
  it.each([
    ['2027-02-01', '1er février 2027'],
    ['2026-12-14', '14 décembre 2026'],
    ['2027-06-30', '30 juin 2027'],
  ])('%s → %s', (iso, attendu) => {
    expect(dateLisible(iso)).toBe(attendu)
  })

  it.each([null, undefined, '', '2027-13-01', '2027-02-30', '01/02/2027', 'n’importe quoi'])('%s → « » (rien n’est inventé)', (valeur) => {
    expect(dateLisible(valeur)).toBe('')
  })
})

describe('intervalleLisible — deux bornes, la forme la plus courte qui reste juste', () => {
  it.each([
    ['2026-12-12', '2026-12-13', 'du 12 au 13 décembre 2026'],
    ['2026-11-30', '2026-12-02', 'du 30 novembre au 2 décembre 2026'],
    ['2026-12-14', '2027-06-30', 'du 14 décembre 2026 au 30 juin 2027'],
    ['2027-02-01', '2027-02-03', 'du 1er au 3 février 2027'],
    ['2026-12-12', '2026-12-12', 'le 12 décembre 2026'],
    ['2027-02-01', null, 'à partir du 1er février 2027'],
    [null, '2027-06-30', 'jusqu’au 30 juin 2027'],
    [null, null, ''],
  ])('%s, %s → %s', (debut, fin, attendu) => {
    expect(intervalleLisible(debut, fin)).toBe(attendu)
  })
})

describe('lignesDesDates — ce que la carte dit des dates', () => {
  const periode = (extra = {}) => ({
    enrollment_opens_at: null, enrollment_closes_at: null, starts_on: null, ends_on: null, certificate_available_at: null, ...extra,
  })

  it('les trois lignes, libellées, dans l’ordre de la période', () => {
    expect(lignesDesDates(periode({
      enrollment_opens_at: '2026-12-12', enrollment_closes_at: '2026-12-13',
      starts_on: '2026-12-14', ends_on: '2027-06-30', certificate_available_at: '2027-07-30',
    }))).toEqual([
      { cle: 'inscriptions', texte: 'Inscriptions : du 12 au 13 décembre 2026' },
      { cle: 'cours', texte: 'Cours : du 14 décembre 2026 au 30 juin 2027' },
      { cle: 'attestation', texte: 'Attestation : 30 juillet 2027' },
    ])
  })

  it('la carte du 14/12 (« 2027-02-01 → — ») : une seule ligne, lisible', () => {
    expect(lignesDesDates(periode({ starts_on: '2027-02-01' }))).toEqual([
      { cle: 'cours', texte: 'Cours : à partir du 1er février 2027' },
    ])
  })

  it('aucune date : aucune ligne', () => {
    expect(lignesDesDates(periode())).toEqual([])
  })
})

describe('#785 — à l’ouest de Greenwich, le jour reste le bon', () => {
  const avant = process.env.TZ
  beforeAll(() => { process.env.TZ = 'America/Los_Angeles' })
  afterAll(() => { process.env.TZ = avant })

  it('le piège mord bien ici : new Date(\'2027-02-01\') donne la veille', () => {
    expect(new Date('2027-02-01').getDate()).toBe(31)
  })

  it('le module, lui, garde le 1er février', () => {
    expect(dateLisible('2027-02-01')).toBe('1er février 2027')
    expect(intervalleLisible('2026-12-01', '2026-12-31')).toBe('du 1er au 31 décembre 2026')
  })
})

/**
 * #786 / #787 (2e partie) — les mesures pures des tableaux en cartes au téléphone (e2e/cartes-au-telephone.mjs). Chacune
 * est vue VERTE sur la bonne lecture et ROUGE sur celle de l'écran d'avant (tableau de 600 px dans un écran de 390).
 */
import { describe, it, expect } from 'vitest'
import { dansLEcran, semantiqueDeTableau } from '../../e2e/cartes-au-telephone.mjs'

describe('#786/#787 — dansLEcran', () => {
  it('une boîte entière entre 0 et 390 px : dans l’écran', () => {
    expect(dansLEcran([{ x: 16, width: 120 }, { x: 300, width: 74 }], 390)).toBe(true)
  })

  it('« Modifier » à x = 452 (tableau de 600 px) : hors de l’écran', () => {
    expect(dansLEcran([{ x: 452, width: 96 }], 390)).toBe(false)
  })

  it('une boîte coupée par le bord droit : hors de l’écran', () => {
    expect(dansLEcran([{ x: 340, width: 80 }], 390)).toBe(false)
  })

  it('introuvable (null), sans largeur, ou rien à mesurer : jamais « dans l’écran »', () => {
    expect(dansLEcran([null], 390)).toBe(false)
    expect(dansLEcran([{ x: 10, width: 0 }], 390)).toBe(false)
    expect(dansLEcran([], 390)).toBe(false)
  })
})

describe('#786/#787 — semantiqueDeTableau (arbre d’accessibilité de Chromium)', () => {
  it('un tableau, deux lignes, des cellules : c’est un tableau', () => {
    expect(semantiqueDeTableau(['RootWebArea', 'table', 'rowgroup', 'row', 'columnheader', 'row', 'cell'])).toBe(true)
    expect(semantiqueDeTableau(['table', 'row', 'row', 'gridcell'])).toBe(true)
  })

  it('des lignes devenues de simples blocs (rôle perdu) : ce n’est plus un tableau', () => {
    expect(semantiqueDeTableau(['RootWebArea', 'generic', 'generic', 'StaticText'])).toBe(false)
    expect(semantiqueDeTableau(['table', 'row', 'generic', 'generic'])).toBe(false)
  })
})

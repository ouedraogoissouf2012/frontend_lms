/**
 * #873 — la place d'un menu de ligne dans la fenêtre (`placerMenu`, pur) : sous son bouton, aligné sur son bord droit,
 * JAMAIS hors de la fenêtre (une marge de 8 px de chaque côté) ; au-dessus quand la place manque dessous. C'est ce qui
 * garde le menu dans l'écran à 390 px, quelle que soit la ligne.
 */
import { describe, expect, it } from 'vitest'
import { placerMenu } from '@/utils/placerMenu'

const GRAND = { largeur: 1280, hauteur: 800 }
const TELEPHONE = { largeur: 390, hauteur: 844 }
const MENU = { largeur: 200, hauteur: 120 }
const ancre = (gauche, haut, largeur = 44, hauteur = 44) => ({ gauche, haut, droite: gauche + largeur, bas: haut + hauteur })

describe('#873 — placerMenu', () => {
  it('sous le bouton (4 px d’écart), aligné sur son bord droit', () => {
    expect(placerMenu({ ancre: ancre(900, 300), menu: MENU, fenetre: GRAND }))
      .toEqual({ haut: 348, gauche: 744, largeur: 200 })
  })

  it('un bouton près du bord gauche : le menu commence à la marge, pas hors de l’écran', () => {
    expect(placerMenu({ ancre: ancre(10, 300), menu: MENU, fenetre: TELEPHONE }).gauche).toBe(8)
  })

  it('un bouton contre le bord droit à 390 px : le menu finit à la marge', () => {
    const { gauche, largeur } = placerMenu({ ancre: ancre(350, 300), menu: MENU, fenetre: TELEPHONE })
    expect(gauche + largeur).toBe(382)
  })

  it('la dernière ligne, en bas de l’écran : le menu s’ouvre AU-DESSUS du bouton', () => {
    expect(placerMenu({ ancre: ancre(300, 780, 44, 44), menu: MENU, fenetre: TELEPHONE }).haut).toBe(780 - 4 - 120)
  })

  it('ni dessous ni dessus : le menu est ramené DANS la fenêtre, son bas à la marge', () => {
    expect(placerMenu({ ancre: ancre(100, 40), menu: MENU, fenetre: { largeur: 390, hauteur: 150 } }).haut).toBe(150 - 8 - 120)
  })

  it('un menu plus haut que la fenêtre commence à la marge du haut (il défile en lui-même)', () => {
    expect(placerMenu({ ancre: ancre(100, 40), menu: { largeur: 200, hauteur: 400 }, fenetre: TELEPHONE }).haut).toBe(84 + 4)
    expect(placerMenu({ ancre: ancre(100, 40), menu: { largeur: 200, hauteur: 900 }, fenetre: TELEPHONE }).haut).toBe(8)
  })

  it('un menu plus large que la fenêtre est ramené à sa largeur, marges comprises', () => {
    expect(placerMenu({ ancre: ancre(300, 100), menu: { largeur: 600, hauteur: 120 }, fenetre: TELEPHONE }))
      .toEqual({ haut: 148, gauche: 8, largeur: 374 })
  })
})

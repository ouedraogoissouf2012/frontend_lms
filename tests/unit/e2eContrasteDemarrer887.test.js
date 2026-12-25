/**
 * #887 — les constats purs du parcours E2E « le refus de démarrage lisible sur son fond » (e2e/contraste-demarrer.mjs).
 * Le contraste est celui de WCAG 2.x ; un refus non lu, ou lu sous 4,5:1, est rouge.
 */
import { describe, it, expect } from 'vitest'
import {
  BOUTONS_DE_LA_SALLE, CONTRASTE_MIN, LIEUX, LISIBLE,
  constater, constatsContraste, constatsContrasteSalle, contraste, fondVu, lectureDuContraste, lireCouleur, resumeContraste,
} from '../../e2e/contraste-demarrer.mjs'

const NOIR = { r: 0, g: 0, b: 0 }
const BLANC = { r: 255, g: 255, b: 255 }

describe('couleurs et contraste', () => {
  it('lit rgb() et rgba(), refuse le reste', () => {
    expect(lireCouleur('rgb(31, 41, 55)')).toEqual({ r: 31, g: 41, b: 55, a: 1 })
    expect(lireCouleur('rgba(0, 0, 0, 0)')).toEqual({ r: 0, g: 0, b: 0, a: 0 })
    expect(lireCouleur('rgb(10 20 30 / 50%)')).toEqual({ r: 10, g: 20, b: 30, a: 0.5 })
    expect(lireCouleur('transparent')).toBeNull()
  })
  it('les bornes de WCAG : noir sur blanc 21:1, une couleur sur elle-même 1:1', () => {
    expect(contraste(NOIR, BLANC)).toBeCloseTo(21, 5)
    expect(contraste(BLANC, BLANC)).toBeCloseTo(1, 5)
  })
  it('le fond vu : les transparents sont sautés, le premier opaque arrête, un translucide se pose dessus', () => {
    expect(fondVu(['rgba(0, 0, 0, 0)', 'rgb(31, 41, 55)', 'rgb(255, 255, 255)'])).toEqual({ r: 31, g: 41, b: 55, a: 1 })
    expect(fondVu(['rgba(0, 0, 0, 0.5)', 'rgb(255, 255, 255)'])).toEqual({ r: 127.5, g: 127.5, b: 127.5, a: 1 })
    expect(fondVu([])).toEqual({ ...BLANC, a: 1 })
  })
})

describe('lectureDuContraste', () => {
  it('le défaut de #887 : rouge foncé sur gray-800, 1,77:1', () => {
    expect(lectureDuContraste({ couleur: 'rgb(153, 27, 27)', fonds: ['rgba(0, 0, 0, 0)', 'rgb(31, 41, 55)'] }))
      .toBe('illisible : 1.77:1 (#991b1b sur #1f2937)')
  })
  it('rouge clair sur gray-800, rouge foncé sur fond clair : lisibles', () => {
    expect(lectureDuContraste({ couleur: 'rgb(252, 165, 165)', fonds: ['rgb(31, 41, 55)'] })).toBe(LISIBLE)
    expect(lectureDuContraste({ couleur: 'rgb(153, 27, 27)', fonds: ['rgb(248, 250, 252)'] })).toBe(LISIBLE)
  })
  it('un texte translucide est mesuré tel qu’il est vu', () => {
    expect(lectureDuContraste({ couleur: 'rgba(0, 0, 0, 0.1)', fonds: ['rgb(255, 255, 255)'] })).toMatch(/^illisible : 1\.\d\d:1/)
  })
  it('refus non lu : rouge', () => {
    expect(lectureDuContraste(null)).toBe('refus non lu')
  })
})

describe('constater et resumeContraste', () => {
  const vertes = Object.fromEntries(LIEUX.map(({ cle }) => [cle, LISIBLE]))
  it('quatre lieux, attendus lisibles au-delà de 4,5:1', () => {
    expect(CONTRASTE_MIN).toBe(4.5)
    expect(constatsContraste().map((c) => c.ou)).toEqual(['carteClair', 'carteSombre', 'ficheClair', 'ficheSombre'])
    expect(constater(constatsContraste(), vertes).every((c) => c.vert)).toBe(true)
  })
  it('un lieu illisible : rouge, avec la mesure', () => {
    const r = constater(constatsContraste(), { ...vertes, carteClair: 'illisible : 1.77:1 (#991b1b sur #1f2937)' })
    expect(r[0]).toMatchObject({ vert: false, lu: 'illisible : 1.77:1 (#991b1b sur #1f2937)' })
  })
  it('rien de lu : aucun vert ; résumé ROUGE sur un échec du parcours, VERT seulement si tout l’est', () => {
    expect(constater(constatsContraste(), {}).some((c) => c.vert)).toBe(false)
    const ok = (taille) => ({ taille, echec: null, constats: constater(constatsContraste(), vertes) })
    expect(resumeContraste([ok('grand'), ok('telephone')]).vert).toBe(true)
    const { vert, markdown } = resumeContraste([{ taille: 'grand', echec: 'carte absente', constats: [] }])
    expect(vert).toBe(false)
    expect(markdown).toContain('- ROUGE : carte absente')
    expect(resumeContraste([]).vert).toBe(false)
  })
})

describe('#887 — les boutons pleins de la barre de la salle (lus par le parcours de la barre)', () => {
  it('quatre lectures : Arrêter et Quitter, en clair et en sombre, attendues lisibles', () => {
    const constats = constatsContrasteSalle()
    expect(constats.map((c) => c.ou)).toEqual(BOUTONS_DE_LA_SALLE.map((b) => b.cle))
    expect(constats.map((c) => c.ou)).toEqual(['salleArreterClair', 'salleArreterSombre', 'salleQuitterClair', 'salleQuitterSombre'])
    expect(constats.every((c) => c.attendu === LISIBLE && c.libelle.endsWith('(#887)'))).toBe(true)
  })
  it('le défaut : blanc sur rouge-500, 3,76:1 — rouge', () => {
    const lu = lectureDuContraste({ couleur: 'rgb(255, 255, 255)', fonds: ['rgb(239, 68, 68)'] })
    expect(lu).toBe('illisible : 3.76:1 (#ffffff sur #ef4444)')
    expect(constater(constatsContrasteSalle(), { salleQuitterClair: lu })[2]).toMatchObject({ vert: false, lu })
  })
})

// @vitest-environment node
/**
 * #855 : les constats purs du parcours E2E « le tableau de bord de l'apprenant sans N/A » (e2e/sans-na.mjs), et le
 * sigle ajouté au juge des écrans (BRUT, e2e/ecran.mjs) : un écran qui l'affiche n'est plus vert.
 */
import { describe, expect, it } from 'vitest'
import { BRUT } from '../../e2e/ecran.mjs'
import { constater, contrastes, nomDeCapture, resumer } from '../../e2e/sans-na.mjs'

const LISIBLE = { couleur: 'rgb(17, 24, 39)', fond: 'rgb(255, 255, 255)' }
const APRES = {
  titre: 'Tableau de bord',
  texte: 'Tableau de bord\nMoyenne Générale\nPas encore de moyenne\nTaux de Présence\nPas encore mesuré',
  attributs: [],
  moyenne: 'Pas encore de moyenne',
  presence: 'Pas encore mesuré',
  valeurs: [{ texte: 'Pas encore de moyenne', ...LISIBLE }, { texte: 'Pas encore mesuré', ...LISIBLE }],
}
const rouges = (lu) => constater(lu).filter((c) => !c.vert).map((c) => c.libelle)

describe('#855 — constats du parcours', () => {
  it('l’écran attendu est vert', () => {
    expect(rouges(APRES)).toEqual([])
  })

  it('une vraie moyenne et un vrai taux sont verts', () => {
    expect(rouges({ ...APRES, moyenne: '12.5', presence: '87%' })).toEqual([])
  })

  it('l’écran d’avant (« N/A », « — », « Dashboard Étudiant ») est rouge sur chaque constat', () => {
    const avant = { ...APRES, titre: 'Dashboard Étudiant', texte: 'Moyenne Générale\nN/A', moyenne: 'N/A', presence: '—', attributs: ['Classe: N/A'] }
    expect(rouges(avant)).toEqual([
      'le titre est « Tableau de bord »',
      'aucun « N/A » dans le texte affiché',
      'aucun « N/A » dans un title ou un aria-label',
      'la moyenne est un nombre ou « Pas encore de moyenne »',
      'le taux de présence est un pourcentage ou « Pas encore mesuré »',
    ])
  })

  it('le contraste est mesuré et relevé, hors verdict', () => {
    expect(contrastes([{ texte: 'Non renseigné', couleur: 'rgb(0, 0, 0)', fond: 'rgb(255, 255, 255)' }])).toEqual(['« Non renseigné » 21:1 (rgb(0, 0, 0) sur rgb(255, 255, 255))'])
    expect(rouges({ ...APRES, valeurs: [{ texte: 'x', couleur: 'rgb(220, 220, 220)', fond: 'rgb(255, 255, 255)' }] })).toEqual([])
  })

  it('le résumé est rouge sur un échec du parcours, vert sinon', () => {
    expect(resumer([{ taille: 'grand', theme: 'clair', echec: 'connexion refusée', constats: [] }]).vert).toBe(false)
    expect(resumer([{ taille: 'grand', theme: 'clair', echec: null, constats: constater(APRES) }]).vert).toBe(true)
    expect(resumer([]).vert).toBe(false)
  })

  it('les captures gardent le même nom avant et après', () => {
    expect(nomDeCapture('telephone', 'sombre')).toBe('tableau-de-bord_telephone_sombre.png')
  })
})

describe('#855 — le juge des écrans refuse le sigle', () => {
  const bruts = (texte) => BRUT.map((re) => texte.match(re)?.[0]).filter(Boolean)
  it('« N/A » affiché est un texte brut ; « Pas encore de moyenne » ne l’est pas', () => {
    expect(bruts('Moyenne Générale\nN/A')).toEqual(['N/A'])
    expect(bruts('Moyenne Générale\nPas encore de moyenne')).toEqual([])
  })
})

// @vitest-environment node
/**
 * #892 : les constats purs du parcours E2E « tiroir ☰ et en-tête du téléphone » (e2e/tiroir-mobile.mjs).
 */
import { describe, expect, it } from 'vitest'
import {
  ECART_LIGNE_MAX_892, ROLES_892, TELEPHONE_892, constaterLEnTete, constaterLeTiroir, nomDeCapture, resumer,
} from '../../e2e/tiroir-mobile.mjs'

const rouges = (constats) => constats.filter((c) => !c.vert)
const BARRE = { gauche: 0, haut: 0, largeur: 390, hauteur: 56 }
// Le rendu attendu : la cloche puis l'avatar, côte à côte, centrés dans l'en-tête de 56px.
const COTE_A_COTE = { barre: BARRE, cloche: { gauche: 278, haut: 6, largeur: 44, hauteur: 44 }, avatar: { gauche: 330, haut: 6, largeur: 44, hauteur: 44 } }
// Le défaut relevé (#892) : la règle mobile globale de `.header-actions` empile la cloche sur l'avatar.
const EMPILES = { barre: BARRE, cloche: { gauche: 330, haut: -20, largeur: 44, hauteur: 44 }, avatar: { gauche: 330, haut: 32, largeur: 44, hauteur: 44 } }

describe('#892 — le jeu du parcours', () => {
  it('cinq rôles, au téléphone (390px)', () => {
    expect(ROLES_892).toEqual(['supradmin', 'admin', 'coordinateur', 'enseignant', 'etudiant'])
    expect(TELEPHONE_892.width).toBe(390)
  })

  it('le nom de capture est le même avant et après', () => {
    expect(nomDeCapture('admin', 'tiroir', 'sombre')).toBe('tiroir-mobile/admin_tiroir_telephone_sombre.png')
  })
})

describe('#892 — constaterLEnTete', () => {
  it('cloche et avatar côte à côte, dans l’en-tête : VERT', () => {
    expect(rouges(constaterLEnTete(COTE_A_COTE))).toEqual([])
  })

  it('cloche empilée sur l’avatar : ROUGE (une ligne, hauteur de l’en-tête), avec les boîtes lues', () => {
    const r = rouges(constaterLEnTete(EMPILES))
    expect(r.map((c) => c.libelle)).toEqual([
      'la cloche et l’avatar côte à côte, sur une seule ligne',
      'la cloche et l’avatar tiennent dans la hauteur de l’en-tête',
    ])
    expect(r[0].lu).toContain('centres à 52px')
  })

  it('même ligne mais l’avatar à GAUCHE de la cloche, ou chevauchant : ROUGE', () => {
    const inverse = { ...COTE_A_COTE, cloche: COTE_A_COTE.avatar, avatar: COTE_A_COTE.cloche }
    expect(rouges(constaterLEnTete(inverse)).map((c) => c.libelle)).toEqual(['la cloche et l’avatar côte à côte, sur une seule ligne'])
    const chevauche = { ...COTE_A_COTE, avatar: { ...COTE_A_COTE.avatar, gauche: 300 } }
    expect(rouges(constaterLEnTete(chevauche))).toHaveLength(1)
  })

  it(`un écart de centres au-delà de ${ECART_LIGNE_MAX_892}px n’est plus une ligne ; à ${ECART_LIGNE_MAX_892}px, si`, () => {
    // Le haut de l'avatar descend de `px` et sa hauteur perd `px` : son centre descend de px / 2.
    const decale = (px) => ({ ...COTE_A_COTE, avatar: { ...COTE_A_COTE.avatar, haut: 6 + px, hauteur: 44 - px } })
    expect(rouges(constaterLEnTete(decale(ECART_LIGNE_MAX_892 * 2 + 2))).map((c) => c.libelle))
      .toEqual(['la cloche et l’avatar côte à côte, sur une seule ligne'])
    expect(rouges(constaterLEnTete(decale(ECART_LIGNE_MAX_892 * 2)))).toEqual([])
  })

  it('aucun en-tête, ou une icône absente : ROUGE, sans autre constat', () => {
    expect(constaterLEnTete(null)).toEqual([{ libelle: 'l’en-tête du téléphone est affiché', vert: false, lu: 'aucun header.mobile-header' }])
    expect(constaterLEnTete({ ...COTE_A_COTE, avatar: null })).toEqual([
      { libelle: 'la cloche et l’avatar sont dans l’en-tête', vert: false, lu: 'cloche : oui ; avatar : non' },
    ])
  })
})

describe('#892 — constaterLeTiroir', () => {
  it('chaque titre suivi d’au moins une entrée : VERT', () => {
    const sections = [{ titre: 'Administration', entrees: ['Matières'] }, { titre: 'Compte', entrees: ['Déconnexion'] }]
    expect(rouges(constaterLeTiroir(sections))).toEqual([])
  })

  it('le tiroir de l’admin avant #892 : « Navigation » sans entrée, ROUGE', () => {
    const sections = [{ titre: 'Navigation', entrees: [] }, { titre: 'Administration', entrees: ['Matières'] }, { titre: 'Compte', entrees: ['Déconnexion'] }]
    expect(rouges(constaterLeTiroir(sections))).toEqual([{ libelle: 'la section « Navigation » a au moins une entrée', vert: false, lu: '0 entrée' }])
  })

  it('le tiroir qui ne s’ouvre pas : ROUGE', () => {
    expect(constaterLeTiroir(null)).toEqual([{ libelle: 'le tiroir ☰ s’ouvre', vert: false, lu: 'aucun .mobile-sidebar' }])
  })
})

describe('#892 — resumer', () => {
  const tout = ROLES_892.map((role) => ({ role, vue: 'tiroir ☰', theme: 'clair', constats: [{ libelle: 'x', vert: true }] }))

  it('tous les rôles joués et verts : VERT', () => {
    expect(resumer(tout).vert).toBe(true)
  })

  it('un rôle non joué, un échec, un constat rouge ou aucun constat : ROUGE', () => {
    expect(resumer(tout.slice(1)).markdown).toContain('ROUGE : le rôle supradmin n’a pas été joué')
    expect(resumer(tout, { echecs: ['admin : erreur'] }).vert).toBe(false)
    expect(resumer([...tout, { role: 'admin', vue: 'v', theme: 'clair', constats: [{ libelle: 'y', vert: false, lu: 'z' }] }]).vert).toBe(false)
    expect(resumer([...tout, { role: 'admin', vue: 'v', theme: 'clair', constats: [] }]).vert).toBe(false)
  })
})

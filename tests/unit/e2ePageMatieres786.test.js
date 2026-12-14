/**
 * #786 — les constats purs du parcours E2E « la page des matières » (e2e/page-matieres.mjs). Chacun est vu VERT sur la
 * bonne lecture et ROUGE sur celle de l'écran d'avant (formulaire déplié, aide muette, en-têtes en capitales).
 */
import { describe, it, expect } from 'vitest'
import { AIDE_COEFFICIENT, AIDE_CREDIT, EN_EVIDENCE, constater, constatsPage, enCapitales, resumePage } from '../../e2e/page-matieres.mjs'

const APRES = (coteACote) => ({
  liste: { formulaireVisible: false, bouton: true, largeurActualiser: 44, memeLigne: true },
  formulaire: { aides: `Coefficient ${AIDE_COEFFICIENT} Crédit ${AIDE_CREDIT}`, coteACote },
  creee: { annonce: `Matière « X » créée (coefficient 1, crédit 1). ${EN_EVIDENCE}`, ligneEnEvidence: true },
  tableau: { capitales: false },
  cartes: { debordePage: false, debordeTableau: false, actionsDansLEcran: true, semantique: true },
})
const AVANT = {
  // Au téléphone, l'actualisation était étirée à toute la largeur (règle mobile globale de `.header-actions`).
  liste: { formulaireVisible: true, bouton: false, largeurActualiser: 334, memeLigne: false },
  formulaire: { aides: 'Coefficient Un entier de 1 à 20. Crédit Un entier de 1 à 60.', coteACote: false },
  creee: { annonce: 'Matière « X » créée (coefficient 1, crédit 1).', ligneEnEvidence: false },
  tableau: { capitales: true },
}
/** Au téléphone, avant la 2e partie de #786 : le tableau garde 600 px (cadre qui défile), « Modifier » démarre hors de l'écran. */
const CARTES_AVANT = { debordePage: false, debordeTableau: true, actionsDansLEcran: false, semantique: true }

describe('#786 — constats du parcours E2E', () => {
  it('grand écran, la bonne lecture : tout est VERT', () => {
    expect(constater(constatsPage('grand'), APRES(true)).filter((c) => !c.vert)).toEqual([])
  })

  it('téléphone : une seule colonne attendue', () => {
    expect(constater(constatsPage('telephone'), APRES(false)).filter((c) => !c.vert)).toEqual([])
    expect(constater(constatsPage('telephone'), APRES(true)).filter((c) => !c.vert)).toHaveLength(1)
  })

  it('grand écran, l’écran d’avant : chaque constat est ROUGE', () => {
    expect(constater(constatsPage('grand'), AVANT).every((c) => !c.vert)).toBe(true)
  })

  it('l’actualisation : 44 px est carré ; 49 px, 334 px ou introuvable (null) ne le sont pas', () => {
    const [carre] = constatsPage('telephone').filter((c) => c.ou === 'liste.largeurActualiser')
    const vu = (largeurActualiser) => constater([carre], { liste: { largeurActualiser } })[0].vert
    expect(vu(44)).toBe(true)
    expect(vu(48)).toBe(true)
    expect(vu(49)).toBe(false)
    expect(vu(334)).toBe(false)
    expect(vu(null)).toBe(false)
  })

  it('au téléphone, l’écran d’avant : le tableau déborde et « Modifier » est hors de l’écran (ROUGES)', () => {
    const rouges = constater(constatsPage('telephone'), { ...APRES(false), cartes: CARTES_AVANT }).filter((c) => !c.vert)
    expect(rouges.map((c) => c.libelle)).toEqual([
      'au téléphone, le tableau tient dans son cadre',
      '« Modifier » de la matière créée est dans l’écran',
    ])
  })

  it('les constats des cartes ne valent qu’au téléphone', () => {
    expect(constatsPage('grand').some((c) => c.ou.startsWith('cartes.'))).toBe(false)
    expect(constatsPage('telephone').filter((c) => c.ou.startsWith('cartes.'))).toHaveLength(4)
  })

  it('enCapitales : « MATIÈRE » oui, « Matière » non, « - » ignoré', () => {
    expect(enCapitales(['MATIÈRE', 'COEF.'])).toBe(true)
    expect(enCapitales(['Matière', 'Coefficient', '-'])).toBe(false)
  })

  it('le résumé est ROUGE dès un échec ou un constat rouge, VERT sinon', () => {
    expect(resumePage([{ taille: 'grand', echec: null, constats: [{ libelle: 'a', attendu: true, vert: true }] }]).vert).toBe(true)
    expect(resumePage([{ taille: 'grand', echec: 'aucun formulaire', constats: [] }]).vert).toBe(false)
    expect(resumePage([]).vert).toBe(false)
  })
})

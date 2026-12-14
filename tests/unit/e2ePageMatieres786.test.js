/**
 * #786 — les constats purs du parcours E2E « la page des matières » (e2e/page-matieres.mjs). Chacun est vu VERT sur la
 * bonne lecture et ROUGE sur celle de l'écran d'avant (formulaire déplié, aide muette, en-têtes en capitales).
 */
import { describe, it, expect } from 'vitest'
import { AIDE_COEFFICIENT, AIDE_CREDIT, EN_EVIDENCE, constater, constatsPage, enCapitales, resumePage } from '../../e2e/page-matieres.mjs'

const APRES = (coteACote) => ({
  liste: { formulaireVisible: false, bouton: true },
  formulaire: { aides: `Coefficient ${AIDE_COEFFICIENT} Crédit ${AIDE_CREDIT}`, coteACote },
  creee: { annonce: `Matière « X » créée (coefficient 1, crédit 1). ${EN_EVIDENCE}`, ligneEnEvidence: true },
  tableau: { capitales: false },
})
const AVANT = {
  liste: { formulaireVisible: true, bouton: false },
  formulaire: { aides: 'Coefficient Un entier de 1 à 20. Crédit Un entier de 1 à 60.', coteACote: false },
  creee: { annonce: 'Matière « X » créée (coefficient 1, crédit 1).', ligneEnEvidence: false },
  tableau: { capitales: true },
}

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

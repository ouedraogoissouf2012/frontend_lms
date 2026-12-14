/**
 * #787 — les constats purs du parcours E2E « la page des utilisateurs » (e2e/page-utilisateurs.mjs). Chacun est vu
 * VERT sur la bonne lecture et ROUGE sur celle de l'écran d'avant (formulaire déplié, total sans l'encadrement).
 */
import { describe, it, expect } from 'vitest'
import { AIDE_ENSEIGNANT, EN_EVIDENCE, SUITE, constater, constatsPage, resumePage, totalConcorde } from '../../e2e/page-utilisateurs.mjs'

const APRES = (coteACote) => ({
  liste: { formulaireVisible: false, bouton: true, memeLigne: true, totalConcorde: true },
  formulaire: { motDePasse: false, aideRole: `Rôle Enseignant ${AIDE_ENSEIGNANT}`, coteACote },
  cree: { annonce: `Compte « X » créé (Enseignant). ${EN_EVIDENCE}`, ligneEnEvidence: true, suite: `… ${SUITE} …` },
})
const AVANT = {
  liste: { formulaireVisible: true, bouton: false, memeLigne: false, totalConcorde: false },
  formulaire: { motDePasse: true, aideRole: 'Rôle Enseignant', coteACote: false },
  cree: { annonce: 'Compte « X » créé (Enseignant).', ligneEnEvidence: false, suite: '' },
}

describe('#787 — constats du parcours E2E', () => {
  it('grand écran, la bonne lecture : tout est VERT', () => {
    expect(constater(constatsPage('grand'), APRES(true)).filter((c) => !c.vert)).toEqual([])
  })

  it('téléphone : une seule colonne attendue', () => {
    expect(constater(constatsPage('telephone'), APRES(false)).filter((c) => !c.vert)).toEqual([])
  })

  it('l’écran d’avant : chaque constat est ROUGE', () => {
    expect(constater(constatsPage('grand'), AVANT).every((c) => !c.vert)).toBe(true)
  })

  it('totalConcorde : « 3 » et 3 lignes oui ; « 0 » et 1 ligne (l’admin) non ; « — » jamais', () => {
    expect(totalConcorde('3', 3)).toBe(true)
    expect(totalConcorde('0', 1)).toBe(false)
    expect(totalConcorde('—', 0)).toBe(false)
  })

  it('le résumé est ROUGE dès un échec ou un constat rouge', () => {
    expect(resumePage([{ taille: 'grand', echec: null, constats: [{ libelle: 'a', attendu: true, vert: true }] }]).vert).toBe(true)
    expect(resumePage([{ taille: 'grand', echec: 'x', constats: [] }]).vert).toBe(false)
    expect(resumePage([]).vert).toBe(false)
  })
})

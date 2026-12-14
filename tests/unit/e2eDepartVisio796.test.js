/**
 * #796 — les constats purs du parcours E2E « Quitter le cours propose de terminer la séance » (e2e/depart-visio.mjs).
 * Chacun est vu VERT sur la bonne lecture et ROUGE sur celle de l'écran d'avant.
 */
import { describe, it, expect } from 'vitest'
import { EXPLICATION, FAIRE_L_APPEL, FENETRE, TERMINEE, constater, constatsDepart, lectureDeLIssue, resumeDepart } from '../../e2e/depart-visio.mjs'

const FENETRE_LUE = `Quitter le cours ${FENETRE} ${EXPLICATION} Rester dans le cours Quitter seulement Terminer la séance pour tous`

describe('#796 — constats du parcours E2E', () => {
  it('grand écran, la bonne lecture : tout est VERT', () => {
    const r = constater(constatsDepart('grand'), {
      fenetre: FENETRE_LUE, issue: lectureDeLIssue(200, 'terminee'), apres: `Séance terminée ${TERMINEE} ${FAIRE_L_APPEL} Fermer`,
    })
    expect(r.filter((c) => !c.vert)).toEqual([])
    expect(r).toHaveLength(6)
  })

  it('grand écran, l’écran d’avant (sortie sans question, rien de terminé) : ROUGE partout', () => {
    const r = constater(constatsDepart('grand'), { fenetre: '', issue: lectureDeLIssue(null, 'active'), apres: '' })
    expect(r.every((c) => !c.vert)).toBe(true)
  })

  it('téléphone : « Quitter seulement » ne termine rien ; un end-visio parti est ROUGE', () => {
    const constats = constatsDepart('telephone')
    expect(constats).toHaveLength(4)
    const issue = (lu) => constater(constats, { fenetre: FENETRE_LUE, issue: lu }).at(-1).vert
    expect(issue(lectureDeLIssue(null, 'active'))).toBe(true)
    expect(issue(lectureDeLIssue(200, 'terminee'))).toBe(false)
  })

  it('après la fin, sans appel servi : le constat « Faire l’appel » est ROUGE (il doit l’être pour l’école LMS)', () => {
    const r = constater(constatsDepart('grand'), { fenetre: FENETRE_LUE, issue: lectureDeLIssue(200, 'terminee'), apres: TERMINEE })
    expect(r.filter((c) => !c.vert).map((c) => c.attendu)).toEqual([FAIRE_L_APPEL])
  })

  it('le résumé est ROUGE dès un échec ou un constat rouge', () => {
    expect(resumeDepart([{ taille: 'grand', echec: null, constats: [{ libelle: 'a', attendu: 'b', vert: true }] }]).vert).toBe(true)
    expect(resumeDepart([{ taille: 'grand', echec: 'la salle ne s’est pas ouverte', constats: [] }]).vert).toBe(false)
    expect(resumeDepart([]).vert).toBe(false)
  })
})

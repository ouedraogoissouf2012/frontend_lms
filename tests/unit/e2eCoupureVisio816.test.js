/**
 * #816 — les constats de l'étape E2E « coupure de la visio » (e2e/coupure-visio.mjs) : ce que le parcours juge, et
 * qu'ils rougissent sur l'écran d'avant (la salle fermée en silence, sans un mot).
 */
import { describe, it, expect } from 'vitest'
import {
  CONSTATS_COUPURE, NON_SUIVIE, NOUVELLE_SESSION, RETABLIE, RETOUR_REUSSI, SALLE_FERMEE, SALLE_OUVERTE, VISIO_TERMINEE,
  apresLeRetour, constater, etatDeLaSalle, nouvelleSession, resumeCoupure,
} from '../../e2e/coupure-visio.mjs'
import { RETOUR_REUSSI as RETOUR_DU_PRODUIT } from '@/composables/useRetourDePresence'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

const APRES = Object.freeze({
  retourSalle: SALLE_OUVERTE, retourInfo: `Visio ${RETOUR_REUSSI}`, retourSessions: NOUVELLE_SESSION,
  sansMotifSalle: SALLE_OUVERTE, sansMotifBandeau: `${NON_SUIVIE} Revenir dans le cours`, sansMotifApres: RETABLIE,
  termineeSalle: SALLE_FERMEE, termineeInfo: `Visio ${VISIO_TERMINEE}`,
})

describe('les textes attendus sont ceux du produit', () => {
  it('le retour et le motif de fin viennent des mêmes sources que l’écran', () => {
    expect(RETOUR_REUSSI).toBe(RETOUR_DU_PRODUIT)
    expect(VISIO_TERMINEE).toBe(ERROR_MESSAGES.visioEnded)
  })
})

describe('constater', () => {
  it('l’écran attendu : les 8 constats sont verts', () => {
    const c = constater(APRES)
    expect(c).toHaveLength(CONSTATS_COUPURE.length)
    expect(c.every((x) => x.vert)).toBe(true)
  })

  it('l’écran d’avant (la salle fermée en silence au premier 404) : rouge, sauf « la salle se ferme »', () => {
    const avant = constater({
      retourSalle: SALLE_FERMEE, retourInfo: '', retourSessions: nouvelleSession({ sessions: 1, ouvertes: 1 }, { sessions: 1, ouvertes: 0 }),
      sansMotifSalle: SALLE_FERMEE, sansMotifBandeau: '', sansMotifApres: apresLeRetour(false, false),
      termineeSalle: SALLE_FERMEE, termineeInfo: '',
    })
    expect(avant.map((x) => x.vert)).toEqual([false, false, false, false, false, false, true, false])
  })
})

describe('les lectures', () => {
  it('etatDeLaSalle', () => {
    expect(etatDeLaSalle(true)).toBe(SALLE_OUVERTE)
    expect(etatDeLaSalle(false)).toBe(SALLE_FERMEE)
  })

  it('nouvelleSession : une session de plus, une seule ouverte ; sinon le relevé', () => {
    expect(nouvelleSession({ sessions: 1, ouvertes: 1 }, { sessions: 2, ouvertes: 1 })).toBe(NOUVELLE_SESSION)
    expect(nouvelleSession({ sessions: 1, ouvertes: 1 }, { sessions: 1, ouvertes: 0 })).toBe('1 → 1 session(s), 0 ouverte(s)')
    expect(nouvelleSession({ sessions: 1, ouvertes: 1 }, { sessions: 3, ouvertes: 2 })).not.toBe(NOUVELLE_SESSION)
    expect(nouvelleSession(null, { sessions: 2, ouvertes: 1 })).toBe('serveur non lu')
  })

  it('apresLeRetour : la salle là, le bandeau parti ; sinon dit ce qui manque', () => {
    expect(apresLeRetour(true, false)).toBe(RETABLIE)
    expect(apresLeRetour(true, true)).toBe('salle ouverte, bandeau encore là')
    expect(apresLeRetour(false, false)).toBe('salle fermée, sans bandeau')
  })
})

describe('resumeCoupure', () => {
  it('vert seulement sans échec et sans constat rouge', () => {
    expect(resumeCoupure([{ taille: 'grand', echec: null, constats: constater(APRES) }]).vert).toBe(true)
    expect(resumeCoupure([{ taille: 'grand', echec: 'la salle ne s’est pas montée', constats: [] }]).vert).toBe(false)
    expect(resumeCoupure([]).vert).toBe(false)
  })
})

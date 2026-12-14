// @vitest-environment node
/**
 * #814 — l'outil E2E de la reprise de la visio (e2e/parcours-reprise-visio.mjs) : ses constats sont purs, un échec du
 * parcours est ROUGE, les textes attendus sont ceux que l'écran produit, et l'écran « chargé avant l'arrêt » ne garde
 * que la séance visée, présences non arrêtées, dans chaque enveloppe lue par `extractList`.
 */
import { describe, expect, it } from 'vitest'
import {
  BOUTON_PLEIN, PRESENCES_ARRETEES as ATTENDU_MENTION, REFUS_CONSIGNEE, apparence, constater, ecranChargeAvantLArret,
  resumeReprise,
} from '../../e2e/reprise-visio.mjs'
import { PRESENCES_ARRETEES } from '@/utils/repriseDeVisio'
import { messageForReason } from '@/services/errorHandler'

const VERTES = {
  reprise: 'Visio terminée Reprendre la visio',
  apparence: BOUTON_PLEIN,
  arretee: `Visio terminée ${PRESENCES_ARRETEES}`,
  refus: REFUS_CONSIGNEE,
  bandeau: '',
}

describe('constats du parcours de la reprise', () => {
  it('tout paraît : chaque constat est VERT, le résumé aussi', () => {
    const constats = constater(VERTES)
    expect(constats.every((c) => c.vert)).toBe(true)
    expect(resumeReprise([{ taille: 'grand', echec: null, constats }]).vert).toBe(true)
  })

  it('l’écran d’avant (ni reprise, ni mention, refus en bandeau) est ROUGE, constat par constat', () => {
    const avant = constater({ reprise: 'Visio terminée', apparence: apparence(null), arretee: 'Visio terminée', refus: '', bandeau: REFUS_CONSIGNEE })
    expect(avant.map((c) => c.vert)).toEqual([false, false, false, true, false, false])
  })

  it('un bouton de reprise sous des présences arrêtées est ROUGE', () => {
    const c = constater({ ...VERTES, arretee: `${PRESENCES_ARRETEES} Reprendre la visio` })
    expect(c.find((x) => x.libelle.includes('aucun bouton')).vert).toBe(false)
  })

  it('un échec du parcours est ROUGE, avec sa raison', () => {
    const { markdown, vert } = resumeReprise([{ taille: 'telephone', echec: 'carte introuvable', constats: [] }])
    expect(vert).toBe(false)
    expect(markdown).toContain('ROUGE : carte introuvable')
    expect(resumeReprise([]).vert).toBe(false)
  })

  it('les textes attendus sont ceux de l’écran (règle et catalogue), pas des textes de l’outil', () => {
    expect(ATTENDU_MENTION).toBe(PRESENCES_ARRETEES)
    expect(REFUS_CONSIGNEE).toBe(messageForReason('visio_consignee'))
  })
})

describe('apparence — le bouton se lit au rendu', () => {
  it('un fond plein est un bouton ; un fond transparent ou absent, un texte nu (le défaut vu sur efc5e963)', () => {
    expect(apparence('rgb(59, 130, 246)')).toBe(BOUTON_PLEIN)
    expect(apparence('rgba(0, 0, 0, 0)')).toMatch(/^texte nu/)
    expect(apparence('transparent')).toMatch(/^texte nu/)
    expect(apparence(null)).toMatch(/^texte nu/)
  })
})

describe('ecranChargeAvantLArret', () => {
  const s = (id, arretees) => ({ id, visio_presences_arretees: arretees, visio: { enabled: true, presences_arretees: arretees } })

  it.each([
    ['tableau', (l) => l, (r) => r],
    ['data', (l) => ({ success: true, data: l }), (r) => r.data],
    ['data.seances', (l) => ({ data: { seances: l } }), (r) => r.data.seances],
    ['seances', (l) => ({ seances: l }), (r) => r.seances],
  ])('enveloppe %s : seule la séance visée, présences non arrêtées', (_, envelopper, lire) => {
    const liste = lire(ecranChargeAvantLArret(envelopper([s(1, false), s(2, true)]), 2))
    expect(liste).toEqual([{ id: 2, visio_presences_arretees: false, visio: { enabled: true, presences_arretees: false } }])
  })
})

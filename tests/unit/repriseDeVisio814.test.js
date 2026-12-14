/**
 * front#814 (lms_backend#1888) — la règle du bouton de la visio, lue par les quatre écrans qui la démarrent.
 * Les deux formes de séance (imbriquée, plate) ; la fenêtre du serveur fait foi quand elle est là.
 */
import { describe, expect, it } from 'vitest'
import {
  ACTIONS_VISIO, actionVisio, libelleDuBouton, presencesArretees, LIBELLE_REPRENDRE, LIBELLE_DEMARRER,
} from '@/utils/repriseDeVisio'

const MAINTENANT = new Date('2026-12-14T10:30:00Z')
const FENETRE_OUVERTE = { programmation: { heure_debut: '2026-12-14T10:00:00Z', heure_fin: '2026-12-14T12:00:00Z' } }
const FENETRE_FERMEE = { programmation: { heure_debut: '2026-12-14T07:00:00Z', heure_fin: '2026-12-14T09:00:00Z' } }

const imbriquee = (visio, fenetre = FENETRE_OUVERTE) => ({ ...fenetre, visio: { enabled: true, ...visio } })
const plate = (visio, fenetre = FENETRE_OUVERTE) => ({
  ...fenetre, visio_enabled: true, ...Object.fromEntries(Object.entries(visio).map(([k, v]) => [`visio_${k}`, v])),
})

describe('actionVisio — les cinq états, dans les deux formes', () => {
  for (const [forme, seance] of [['imbriquée', imbriquee], ['plate', plate]]) {
    it(`${forme} : programmée, fenêtre ouverte → démarrer`, () => {
      expect(actionVisio(seance({ status: 'programmee' }), MAINTENANT)).toBe(ACTIONS_VISIO.DEMARRER)
    })
    it(`${forme} : terminée, présences non arrêtées → reprendre`, () => {
      expect(actionVisio(seance({ status: 'terminee', presences_arretees: false }), MAINTENANT)).toBe(ACTIONS_VISIO.REPRENDRE)
    })
    it(`${forme} : présences arrêtées → arretees, même fenêtre ouverte`, () => {
      expect(actionVisio(seance({ status: 'terminee', presences_arretees: true }), MAINTENANT)).toBe(ACTIONS_VISIO.ARRETEES)
    })
    it(`${forme} : fenêtre fermée → passee`, () => {
      expect(actionVisio(seance({ status: 'terminee' }, FENETRE_FERMEE), MAINTENANT)).toBe(ACTIONS_VISIO.PASSEE)
    })
    it(`${forme} : en cours ou sans visio → aucune`, () => {
      expect(actionVisio(seance({ status: 'active', active: true }), MAINTENANT)).toBe(ACTIONS_VISIO.AUCUNE)
      expect(actionVisio({ ...seance({ status: 'programmee' }), visio_enabled: false, visio: { enabled: false } }, MAINTENANT))
        .toBe(ACTIONS_VISIO.AUCUNE)
    })
  }

  it('le détail : la fenêtre du serveur fait foi (can_start)', () => {
    const detail = (canStart) => ({ visio: { enabled: true, status: 'terminee', presences_arretees: false, window: { can_start: canStart } } })
    expect(actionVisio(detail(true), MAINTENANT)).toBe(ACTIONS_VISIO.REPRENDRE)
    expect(actionVisio(detail(false), MAINTENANT)).toBe(ACTIONS_VISIO.PASSEE)
  })

  it('un serveur d’avant #1888 (sans le champ) : jamais « arrêtées »', () => {
    expect(presencesArretees(imbriquee({ status: 'terminee' }))).toBe(false)
    expect(actionVisio(imbriquee({ status: 'terminee' }), MAINTENANT)).toBe(ACTIONS_VISIO.REPRENDRE)
  })
})

describe('libelleDuBouton', () => {
  it('« Reprendre la visio » pour une visio terminée, « Démarrer la visio » sinon, rien sans bouton', () => {
    expect(libelleDuBouton(ACTIONS_VISIO.REPRENDRE)).toBe(LIBELLE_REPRENDRE)
    expect(LIBELLE_REPRENDRE).toBe('Reprendre la visio')
    expect(libelleDuBouton(ACTIONS_VISIO.DEMARRER)).toBe(LIBELLE_DEMARRER)
    expect(libelleDuBouton(ACTIONS_VISIO.ARRETEES)).toBeNull()
    expect(libelleDuBouton(ACTIONS_VISIO.PASSEE)).toBeNull()
  })
})

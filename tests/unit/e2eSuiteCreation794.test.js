/**
 * #794 — les constats purs du parcours E2E « après la création, la suite s'enchaîne » (e2e/suite-creation.mjs).
 * Un constat qui ne rougit jamais ne prouve rien : chacun est vu VERT sur la bonne lecture, ROUGE sur la mauvaise.
 */
import { describe, it, expect } from 'vitest'
import {
  IDENTIFIANT_DE_SALLE, REPERE, annonce, constater, constatsSuite, lectureDuDemarrage, resumeSuite, saisieDans,
} from '../../e2e/suite-creation.mjs'

const TITRE = 'Suite grand, plus tard'
const BONNE = {
  suitePlusTard: `${annonce(TITRE)} lundi 14 décembre 2026 à 12:00. La visio pourra démarrer à partir de 11:45. Terminer | case cochée`,
  repere: `${REPERE} | Maths Visio prête Désactiver`,
  liste: 'Mes séances Maths Visio prête',
  suiteDemarrable: `${annonce('Suite grand, maintenant')} … Démarrer la visio Terminer | case cochée`,
  demarrage: lectureDuDemarrage({ activate: 200, start: 200, join: 200 }, 'active'),
}

describe('#794 — constats du parcours E2E', () => {
  it('la bonne lecture : tout est VERT', () => {
    const r = constater(constatsSuite(TITRE, 'Suite grand, maintenant'), BONNE)
    expect(r.filter((c) => !c.vert)).toEqual([])
    expect(r).toHaveLength(9)
  })

  it('l’écran d’avant (la fenêtre se ferme, l’identifiant affiché) : ROUGE là où il faut', () => {
    const avant = { suitePlusTard: 'fenêtre fermée', repere: '', liste: 'Salle: lms_b7511a34051e8bf9203cd015dab8e4b8eec369ae', suiteDemarrable: 'fenêtre fermée', demarrage: 'aucun bouton « Démarrer la visio »' }
    const rouges = constater(constatsSuite(TITRE, 'Suite grand, maintenant'), avant).filter((c) => !c.vert).map((c) => c.libelle)
    expect(rouges).toEqual([
      'après « Créer la séance », la fenêtre reste et nomme la séance',
      '« Activer la visio maintenant » est cochée',
      'trop tôt : la phrase dit à partir de quelle heure',
      '« Terminer » : la carte de la séance est mise en évidence',
      '« Terminer » : la visio activée se dit « Visio prête »',
      'aucun identifiant technique de salle dans la liste',
      'dans la fenêtre : « Démarrer la visio » est offert',
      '« Démarrer la visio » : activée, démarrée, entrée, en un clic',
    ])
  })

  it('trop tôt, un « Démarrer la visio » offert est ROUGE', () => {
    const r = constater(constatsSuite(TITRE), { ...BONNE, suitePlusTard: `${BONNE.suitePlusTard} Démarrer la visio` })
    expect(r.find((c) => c.libelle === 'trop tôt : aucun « Démarrer la visio »').vert).toBe(false)
  })

  it('un appel du démarrage en échec, ou la visio relue non active : ROUGE', () => {
    const constats = constatsSuite(TITRE, 'x')
    const juge = (demarrage) => constater(constats, { ...BONNE, demarrage }).find((c) => c.libelle.startsWith('« Démarrer')).vert
    expect(juge(lectureDuDemarrage({ activate: 200, start: 409, join: null }, 'programmee'))).toBe(false)
    expect(juge(lectureDuDemarrage({ activate: 200, start: 200, join: 200 }, 'programmee'))).toBe(false)
  })

  it('l’identifiant technique se reconnaît, un texte ordinaire non', () => {
    expect(IDENTIFIANT_DE_SALLE.test('Salle: lms_b7511a34051e8bf9203cd015dab8e4b8eec369ae')).toBe(true)
    expect(IDENTIFIANT_DE_SALLE.test('lms_local Visio prête')).toBe(false)
  })

  it('sans séance démarrable (téléphone) : 7 constats, aucun sur le démarrage', () => {
    expect(constatsSuite(TITRE)).toHaveLength(7)
  })

  it('saisieDans : l’heure locale du navigateur, décalage compris', () => {
    const maintenant = new Date('2026-12-14T09:00:00Z')
    expect(saisieDans(maintenant, 180, 0)).toBe('2026-12-14T12:00')
    expect(saisieDans(maintenant, 10, -60)).toBe('2026-12-14T10:10')
  })

  it('le résumé est ROUGE dès un échec ou un constat rouge', () => {
    expect(resumeSuite([{ taille: 'grand', echec: null, constats: [{ libelle: 'a', attendu: 'b', vert: true }] }]).vert).toBe(true)
    expect(resumeSuite([{ taille: 'grand', echec: 'connexion refusée', constats: [] }]).vert).toBe(false)
    expect(resumeSuite([]).vert).toBe(false)
  })
})

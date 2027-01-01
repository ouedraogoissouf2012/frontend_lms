/**
 * #913 (F3) — le programme semaine par semaine : l'état d'une semaine par rapport au jour de l'école, l'ordre des
 * éléments, le résumé d'une semaine repliée, « Ce que vous avez manqué », les semaines vides à venir regroupées, la
 * charge dite en clair, les initiales.
 */
import { describe, it, expect } from 'vitest'
import {
  chargeEnClair, duree, elementsDeLaSemaine, etatDeLaSemaine, initiales, manquesDeLaFiche, manquesDeLaSemaine, passeLeFiltre,
  resumeDeLaSemaine, seanceALaUne, semaineDeLaPeriode, semainesAAfficher,
} from '@/utils/ficheDeClasseSemaines'

const s = (id, debut, surcharges = {}) => ({ id, titre: `S${id}`, debut, fin: debut, facultative: false, statut: 'terminee', assiduite: null, enregistrement: null, ...surcharges })
const e = (id, ouverture, statut) => ({ id, titre: `E${id}`, ouverture, statut })
const semaine = (debut, fin, seances = [], evaluations = []) => ({ debut, fin, seances, evaluations })

describe('#913 — une semaine du programme', () => {
  it('son état par rapport au jour de l’école', () => {
    const sem = semaine('2027-01-18', '2027-01-24')
    expect(etatDeLaSemaine(sem, '2027-01-25')).toBe('terminee')
    expect(etatDeLaSemaine(sem, '2027-01-18')).toBe('en_cours')
    expect(etatDeLaSemaine(sem, '2027-01-24')).toBe('en_cours')
    expect(etatDeLaSemaine(sem, '2027-01-17')).toBe('a_venir')
  })

  it('séances et évaluations mêlées, dans l’ordre du temps, chacune avec son genre', () => {
    const sem = semaine('2027-01-18', '2027-01-24', [s(2, '2027-01-20T09:00:00Z'), s(1, '2027-01-18T09:00:00Z')], [e(9, '2027-01-19T08:00:00Z', 'a_faire')])
    expect(elementsDeLaSemaine(sem).map((x) => `${x.genre}:${x.id}`)).toEqual(['seance:1', 'evaluation:9', 'seance:2'])
  })

  it('le filtre : séances, évaluations, facultatif', () => {
    const [seance, facultative, evaluation] = [{ genre: 'seance', facultative: false }, { genre: 'seance', facultative: true }, { genre: 'evaluation' }]
    expect([seance, facultative, evaluation].filter((x) => passeLeFiltre(x, 'seances'))).toEqual([seance, facultative])
    expect([seance, facultative, evaluation].filter((x) => passeLeFiltre(x, 'evaluations'))).toEqual([evaluation])
    expect([seance, facultative, evaluation].filter((x) => passeLeFiltre(x, 'facultatif'))).toEqual([facultative])
    expect([seance, facultative, evaluation].filter((x) => passeLeFiltre(x, 'tout'))).toHaveLength(3)
  })

  it('le résumé d’une semaine repliée ; une facultative non suivie n’est pas une manquée', () => {
    const elements = elementsDeLaSemaine(semaine('2027-01-04', '2027-01-10', [
      s(1, '2027-01-04T07:00:00Z', { assiduite: 'suivie' }),
      s(2, '2027-01-05T07:00:00Z', { assiduite: 'suivie' }),
      s(3, '2027-01-06T07:00:00Z', { assiduite: 'manquee' }),
      s(4, '2027-01-07T07:00:00Z', { assiduite: 'non_suivie', facultative: true }),
    ], [e(8, '2027-01-05T08:00:00Z', 'corrige'), e(9, '2027-01-06T08:00:00Z', 'corrige'), e(10, '2027-01-07T08:00:00Z', 'a_venir')]))
    expect(resumeDeLaSemaine(elements)).toBe('3 séances, 2 suivies, 1 manquée, 1 facultative, 2 évaluations corrigées, 1 évaluation à venir')
    expect(manquesDeLaSemaine(elements)).toBe(1)
    expect(resumeDeLaSemaine([])).toBe('Rien de prévu')
    expect(resumeDeLaSemaine([{ genre: 'evaluation', statut: 'a_faire' }, { genre: 'evaluation', statut: 'a_faire' }])).toBe('2 évaluations à faire')
  })

  it('« Ce que vous avez manqué » : séances manquées et évaluations manquées, la plus récente d’abord', () => {
    const semaines = [
      semaine('2027-01-04', '2027-01-10', [s(1, '2027-01-04T07:00:00Z', { assiduite: 'manquee' }), s(2, '2027-01-05T07:00:00Z', { assiduite: 'non_suivie', facultative: true })]),
      semaine('2027-01-11', '2027-01-17', [s(3, '2027-01-12T07:00:00Z', { assiduite: 'suivie' })], [e(9, '2027-01-13T08:00:00Z', 'manquee')]),
    ]
    expect(manquesDeLaFiche(semaines).map((x) => `${x.genre}:${x.id}`)).toEqual(['evaluation:9', 'seance:1'])
  })

  it('les semaines vides à venir qui terminent la plage se regroupent ; une seule reste une semaine', () => {
    const plage = [
      semaine('2027-01-04', '2027-01-10', [s(1, '2027-01-04T07:00:00Z')]),
      semaine('2027-01-11', '2027-01-17'),
      semaine('2027-01-18', '2027-01-24', [s(2, '2027-01-18T07:00:00Z', { statut: 'a_venir' })]),
      semaine('2027-01-25', '2027-01-31'),
      semaine('2027-02-01', '2027-02-07'),
    ]
    const lues = semainesAAfficher(plage, '2027-01-12')
    expect(lues.map((x) => (x.genre === 'semaine' ? `${x.semaine.debut}:${x.etat}` : `plus-tard:${x.du}:${x.au}:${x.nombre}`))).toEqual([
      '2027-01-04:terminee', '2027-01-11:en_cours', '2027-01-18:a_venir', 'plus-tard:2027-01-25:2027-02-07:2',
    ])
    expect(semainesAAfficher(plage.slice(0, 4), '2027-01-12').every((x) => x.genre === 'semaine')).toBe(true)
  })

  it('les semaines terminées vides qui ouvrent la plage se regroupent aussi (plage par défaut : −8 semaines)', () => {
    const plage = [
      semaine('2026-12-28', '2027-01-03'),
      semaine('2027-01-04', '2027-01-10'),
      semaine('2027-01-11', '2027-01-17', [s(1, '2027-01-12T07:00:00Z')]),
      semaine('2027-01-18', '2027-01-24'),
    ]
    expect(semainesAAfficher(plage, '2027-01-19').map((x) => (x.genre === 'semaine' ? `${x.semaine.debut}:${x.etat}` : `${x.genre}:${x.du}:${x.au}:${x.nombre}`))).toEqual([
      'plus-tot:2026-12-28:2027-01-10:2', '2027-01-11:terminee', '2027-01-18:en_cours',
    ])
    expect(semainesAAfficher(plage.slice(1), '2027-01-19').map((x) => x.genre)).toEqual(['semaine', 'semaine', 'semaine'])
  })

  it('la séance à la une : en direct (et la suivante), sinon la prochaine ; aucune sinon', () => {
    const direct = s(2, '2027-01-19T09:00:00Z', { statut: 'en_direct' })
    const apres = s(3, '2027-01-20T09:00:00Z', { statut: 'a_venir' })
    expect(seanceALaUne([semaine('2027-01-18', '2027-01-24', [apres, direct, s(1, '2027-01-18T09:00:00Z')])]))
      .toEqual({ genre: 'direct', seance: direct, ensuite: apres })
    expect(seanceALaUne([semaine('2027-01-18', '2027-01-24', [apres])])).toEqual({ genre: 'prochaine', seance: apres, ensuite: null })
    expect(seanceALaUne([semaine('2027-01-18', '2027-01-24', [s(1, '2027-01-18T09:00:00Z')])])).toBeNull()
  })

  it('« Semaine 3 sur 12 » d’une sous-période ; rien sans elle ou hors de ses dates', () => {
    const trimestre = { libelle: 'Trimestre 2', debut: '2027-01-04', fin: '2027-03-26' }
    expect(semaineDeLaPeriode(trimestre, '2027-01-19')).toEqual({ rang: 3, total: 12 })
    expect(semaineDeLaPeriode(trimestre, '2027-01-04')).toEqual({ rang: 1, total: 12 })
    expect(semaineDeLaPeriode(trimestre, '2027-04-01')).toBeNull()
    expect(semaineDeLaPeriode(null, '2027-01-19')).toBeNull()
  })
})

describe('#913 — la charge et les enseignants', () => {
  it('la charge du serveur, dite en clair ; rien sans semaine planifiée', () => {
    expect(chargeEnClair({ seances_minutes: 660, facultatives_minutes: 60, evaluations: { min: 1, max: 2 }, estimee: false, semaines_planifiees: 3 })).toEqual([
      { valeur: '11 h', texte: 'de séances par semaine' },
      { valeur: '+ 1 h', texte: 'de séances facultatives' },
      { valeur: '1 à 2', texte: 'évaluations par semaine' },
    ])
    expect(chargeEnClair({ seances_minutes: 90, facultatives_minutes: 0, evaluations: { min: 0, max: 0 }, estimee: true, semaines_planifiees: 1 })).toEqual([
      { valeur: '1 h 30', texte: 'de séances par semaine' },
      { valeur: '0', texte: 'évaluation par semaine' },
    ])
    expect(chargeEnClair(null)).toEqual([])
    expect(duree(45)).toBe('45 min')
  })

  it('les initiales d’un enseignant (aucune photo côté serveur)', () => {
    expect(initiales('Koffi Yao')).toBe('KY')
    expect(initiales('Aïcha Diallo Touré')).toBe('AT')
    expect(initiales('Moussa')).toBe('MO')
    expect(initiales('  ')).toBe('?')
  })
})

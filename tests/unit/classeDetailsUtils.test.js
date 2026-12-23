/**
 * Tests des fonctions pures de utils/classeDetails (#H9).
 * Formatage date/heure, duree et statut de fenetre d evaluation.
 */
import { describe, it, expect } from 'vitest'
import {
  formatDate, formatTime, calculateDuration,
  getEvaluationStatusClass, getEvaluationStatusLabel, formatJour
} from '@/utils/classeDetails'

describe('classeDetails utils (#H9)', () => {
  it('formatDate dit « Date non fixée » si vide (#855), sinon date fr', () => {
    expect(formatDate(null)).toBe('Date non fixée')
    expect(formatDate('2026-03-15')).toMatch(/\d{2}\/\d{2}\/\d{4}/)
  })

  it('formatTime dit « Heure non fixée » si vide (#855), sinon HH:MM', () => {
    expect(formatTime(null)).toBe('Heure non fixée')
    expect(formatTime('2026-03-15T08:30:00')).toMatch(/\d{2}:\d{2}/)
  })

  it('calculateDuration calcule les minutes entre debut et fin', () => {
    const s = { programmation: { heure_debut: '2026-03-15T08:00:00', heure_fin: '2026-03-15T09:30:00' } }
    expect(calculateDuration(s)).toBe(90)
    expect(calculateDuration({ programmation: {} })).toBe(0)
  })

  it('getEvaluationStatusClass mappe les etats de fenetre', () => {
    expect(getEvaluationStatusClass(null)).toBe('bg-gray-100 text-gray-700')
    expect(getEvaluationStatusClass({ is_active: true })).toBe('bg-green-100 text-green-700')
    expect(getEvaluationStatusClass({ is_upcoming: true })).toBe('bg-blue-100 text-blue-700')
    expect(getEvaluationStatusClass({ is_past: true })).toBe('bg-gray-100 text-gray-700')
    expect(getEvaluationStatusClass({})).toBe('bg-yellow-100 text-yellow-700')
  })

  it('getEvaluationStatusLabel mappe les libelles', () => {
    expect(getEvaluationStatusLabel(null)).toBe('Non programmée')
    expect(getEvaluationStatusLabel({ is_active: true })).toBe('En cours')
    expect(getEvaluationStatusLabel({ is_upcoming: true, time_until_start: 'dans 2h' })).toBe('Ouvre dans 2h')
    expect(getEvaluationStatusLabel({ is_past: true })).toBe('Terminée')
    expect(getEvaluationStatusLabel({})).toBe('Programmée')
  })

  describe('formatJour (#Planning)', () => {
    // `/lms/classes/{id}` -> emploi_temps_semaine[].programmation.jour porte un
    // numero ISO-8601 (1=Lundi ... 7=Dimanche), mesure : {"jour":"3", "date":
    // "2026-09-02"} et 2026-09-02 EST un mercredi -> convention confirmee.
    // Le composant lisait `seance.jour` (racine, absent) au lieu de
    // `seance.programmation.jour` -> colonne Jour vide a l'ecran.
    it('mappe le numero ISO (chaine ou nombre) au nom francais', () => {
      expect(formatJour('1')).toBe('Lundi')
      expect(formatJour(3)).toBe('Mercredi')
      expect(formatJour('7')).toBe('Dimanche')
    })

    it('dit « Jour non fixé » pour une valeur absente ou hors plage (#855) — jamais un jour invente', () => {
      expect(formatJour(null)).toBe('Jour non fixé')
      expect(formatJour(undefined)).toBe('Jour non fixé')
      expect(formatJour('0')).toBe('Jour non fixé')
      expect(formatJour('8')).toBe('Jour non fixé')
      expect(formatJour('abc')).toBe('Jour non fixé')
    })
  })
})

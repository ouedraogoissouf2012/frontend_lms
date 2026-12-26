/**
 * #871-b, VIS02 / VIS04 (recette du 22/12) — detailsDeProgrammation, pure : ce que la confirmation « Programmer en
 * visio » montre de la séance (titre, classe, créneau, responsable, qui pourra démarrer). La fenêtre et ses deux sites
 * d'appel : programmerEnVisio871b.test.js.
 */
import { describe, it, expect } from 'vitest'
import { detailsDeProgrammation } from '@/utils/programmationVisio'
import { isoAvecDecalage } from '@/utils/dateLocale'

// La carte du TP de demain (SeanceCalendarProjection) : `enseignant` est son responsable (SeanceIdentite, lms#1908).
const TP = {
  id: 90, titre: 'TP de demain',
  date_debut: isoAvecDecalage('2026-12-26T10:00'), date_fin: isoAvecDecalage('2026-12-26T12:00'), heure_fin_estimee: true,
  matiere: { id: 5, nom: 'Mathématiques' }, classe: { id: 11, nom: '6e A' }, enseignant: { id: 40, nom: 'Awa Koné' },
}
const lignes = (details) => Object.fromEntries(details.map((d) => [d.libelle, d.valeur]))

describe('detailsDeProgrammation — ce que la confirmation montre', () => {
  it('titre, classe, créneau (fin estimée dite), responsable, et qui pourra démarrer', () => {
    const l = lignes(detailsDeProgrammation(TP))
    expect(Object.keys(l)).toEqual(['Séance', 'Classe', 'Créneau', 'Enseignant responsable', 'Pourra démarrer la visio'])
    expect(l['Séance']).toBe('TP de demain (Mathématiques)')
    expect(l['Classe']).toBe('6e A')
    expect(l['Créneau']).toMatch(/^26 décembre 2026, 10:00 – 12:00 \(fin estimée\)$/)
    expect(l['Enseignant responsable']).toBe('Awa Koné')
    expect(l['Pourra démarrer la visio']).toBe('Awa Koné, ou un coordinateur de l’école')
  })

  it('une fin réelle n’est pas dite estimée', () => {
    expect(lignes(detailsDeProgrammation({ ...TP, heure_fin_estimee: false }))['Créneau']).not.toContain('estimée')
  })

  it('sans responsable : la séance reste à la gestion, seul un coordinateur pourra démarrer', () => {
    const l = lignes(detailsDeProgrammation({ ...TP, enseignant: { id: null, nom: null } }))
    expect(l['Enseignant responsable']).toBe('Aucun : la séance reste à la gestion')
    expect(l['Pourra démarrer la visio']).toBe('Un coordinateur de l’école')
  })

  it('une séance presque vide (id seul) : des replis en français, jamais « undefined », « null » ni sigle', () => {
    const texte = detailsDeProgrammation({ id: 3 }).map((d) => d.valeur).join(' | ')
    expect(texte).toContain('Sans titre')
    expect(texte).toContain('Sans classe')
    expect(texte).toContain('Date non fixée')
    expect(texte).not.toMatch(/undefined|null|NaN|N\/A/)
  })
})

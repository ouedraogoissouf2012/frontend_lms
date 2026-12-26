/**
 * #871-b, SEA07 (recette du 22/12) — texteFinPrevue, pure : la fin d'une séance dite à l'heure, « Fin prévue à 12 h
 * (durée 2 h) », au lieu de l'opération « début + 2 h ». Sans fin saisie, la durée retenue est celle du serveur
 * (`SeanceCalendarProjection::DUREE_SUPPOSEE_HEURES`, 2 h). Les formulaires : seanceFormulaire871b.test.js.
 */
import { describe, it, expect } from 'vitest'
import { texteFinPrevue } from '@/utils/finPrevue'

describe('SEA07 — texteFinPrevue : la fin dite à l’heure, jamais « début + 2 h »', () => {
  it('sans fin saisie : la fin à début + 2 h, et la durée', () => {
    expect(texteFinPrevue({ debut: '2026-12-26T10:00', fin: '' }))
      .toBe('Fin prévue à 12 h (durée 2 h). Saisissez une fin pour la changer.')
  })

  it('les minutes se disent : « 10 h 30 », « 2 h 30 »', () => {
    expect(texteFinPrevue({ debut: '2026-12-26T08:00', fin: '2026-12-26T10:30' })).toBe('Fin prévue à 10 h 30 (durée 2 h 30).')
    expect(texteFinPrevue({ debut: '2026-12-26T08:15', fin: '' }))
      .toBe('Fin prévue à 10 h 15 (durée 2 h). Saisissez une fin pour la changer.')
  })

  it('une fin un autre jour dit sa date', () => {
    expect(texteFinPrevue({ debut: '2026-12-26T23:00', fin: '' }))
      .toBe('Fin prévue le 27 décembre 2026 à 1 h (durée 2 h). Saisissez une fin pour la changer.')
  })

  it('sans début : la durée retenue, sans heure inventée', () => {
    expect(texteFinPrevue({ debut: '', fin: '' })).toBe('Sans fin saisie, la séance durera 2 h.')
  })

  it('une fin illisible, ou qui ne suit pas le début : rien (l’erreur du champ le dit)', () => {
    expect(texteFinPrevue({ debut: '2026-12-26T10:00', fin: '2026-12-26T09:00' })).toBeNull()
    expect(texteFinPrevue({ debut: '2026-12-26T10:00', fin: 'pas une date' })).toBeNull()
  })
})

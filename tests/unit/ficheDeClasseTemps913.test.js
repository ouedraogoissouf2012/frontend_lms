/**
 * #913 (F3) — les heures de la fiche de classe, dans le fuseau de l'ÉCOLE (lms_backend#1975 : instants ISO UTC et
 * `fuseau`), jamais dans celui du navigateur. Le jeu du serveur : une séance du dimanche 23:30 UTC est rangée au lundi
 * dans une école à GMT+1 ; ici, elle s'affiche aussi lundi, à 00:30.
 */
import { describe, it, expect } from 'vitest'
import {
  caseDeDate, decalageDuFuseau, fuseauSur, heureDansLeFuseau, heureDeLEcole, jourCourt, jourDansLeFuseau, plageDeJours,
} from '@/utils/ficheDeClasseTemps'

describe('#913 — les heures dans le fuseau de l’école', () => {
  it('une séance du dimanche 23:30 UTC est lundi 00:30 à Lagos, dimanche 23:30 à Abidjan', () => {
    const instant = '2027-01-10T23:30:00+00:00'
    expect(heureDansLeFuseau(instant, 'Africa/Lagos')).toBe('00:30')
    expect(jourDansLeFuseau(instant, 'Africa/Lagos')).toBe('2027-01-11')
    expect(heureDansLeFuseau(instant, 'Africa/Abidjan')).toBe('23:30')
    expect(jourDansLeFuseau(instant, 'Africa/Abidjan')).toBe('2027-01-10')
  })

  it('le décalage est calculé : GMT, GMT+1, et une demi-heure se dit', () => {
    expect(decalageDuFuseau('Africa/Abidjan', '2027-01-19T10:00:00Z')).toBe('GMT')
    expect(decalageDuFuseau('Africa/Lagos', '2027-01-19T10:00:00Z')).toBe('GMT+1')
    expect(decalageDuFuseau('Asia/Kolkata', '2027-01-19T10:00:00Z')).toBe('GMT+5:30')
    expect(decalageDuFuseau('America/Sao_Paulo', '2027-01-19T10:00:00Z')).toBe('GMT-3')
  })

  it('l’heure de l’école : le libellé des réglages pour un fuseau proposé, sinon la zone et son décalage', () => {
    expect(heureDeLEcole('Africa/Abidjan')).toBe('heure d’Abidjan (GMT)')
    expect(heureDeLEcole('Africa/Lagos')).toBe('heure de Cotonou (GMT+1)')
    expect(heureDeLEcole('America/Sao_Paulo', new Date('2027-01-19T10:00:00Z'))).toBe('heure de Sao Paulo (GMT-3)')
  })

  it('une zone inconnue ou absente vaut GMT (Abidjan), jamais une exception à l’écran', () => {
    expect(fuseauSur('Pas/UneZone')).toBe('Africa/Abidjan')
    expect(fuseauSur('')).toBe('Africa/Abidjan')
    expect(fuseauSur(null)).toBe('Africa/Abidjan')
    expect(heureDansLeFuseau('2027-01-19T10:05:00Z', 'Pas/UneZone')).toBe('10:05')
  })

  it('les dates du calendrier ne changent pas de jour, quel que soit le fuseau du navigateur', () => {
    expect(jourCourt('2027-01-04')).toBe('lun. 4 janv.')
    expect(plageDeJours('2027-01-04', '2027-01-10')).toBe('du lun. 4 janv. au dim. 10 janv.')
    expect(caseDeDate('2027-01-10T23:30:00Z', 'Africa/Lagos')).toEqual({ jour: '2027-01-11', semaine: 'lun', quantieme: 11 })
  })
})

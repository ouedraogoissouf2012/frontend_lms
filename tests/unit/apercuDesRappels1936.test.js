/**
 * lms_backend#1936 (R4) : l'aperçu des envois de la carte « Rappels de séance » est une fonction PURE de la saisie,
 * pour une séance d'exemple (le jeudi 21 janvier 2027 à 10:00, heure de l'école). Il ne dépend ni de l'horloge ni du
 * fuseau du navigateur : le fuseau de l'école ne change que le nom de l'heure.
 */
import { describe, it, expect } from 'vitest'
import { SEANCE_D_EXEMPLE, TEXTES_APERCU, apercuDesEnvois, dateDeLApercu } from '@/utils/apercuDesRappels'

const DEFAUT = Object.freeze({
  actifs: true, premier_rappel_minutes: 1440, second_rappel_minutes: 15,
  apprenants: true, enseignant: true, facultatives: true,
})
const GMT = 'heure d’Abidjan (GMT)'
const GMT1 = 'heure de Cotonou (GMT+1)'

describe('L’aperçu des envois de rappel (lms_backend#1936, R4)', () => {
  it('le défaut de la maquette : la veille à 10:00 puis 15 min avant, aux apprenants et à l’enseignant', () => {
    expect(dateDeLApercu(SEANCE_D_EXEMPLE.debut)).toBe('jeudi 21 janvier à 10:00')
    expect(apercuDesEnvois(DEFAUT, GMT)).toEqual({
      aucun: null,
      envois: [`Le mercredi 20 janvier à 10:00, ${GMT}`, `Le jeudi 21 janvier à 09:45, ${GMT}`],
      destinataires: 'Envoyé aux apprenants et à l’enseignant, sauf aux personnes qui ont coupé leurs rappels.',
      facultatives: TEXTES_APERCU.avecFacultatives,
    })
  })

  it('12 h avant et GMT+1 : les heures restent celles de l’école, seul le nom de l’heure change', () => {
    const apercu = apercuDesEnvois({ ...DEFAUT, premier_rappel_minutes: 720, second_rappel_minutes: 60 }, GMT1)
    expect(apercu.envois).toEqual([`Le mercredi 20 janvier à 22:00, ${GMT1}`, `Le jeudi 21 janvier à 09:00, ${GMT1}`])
  })

  it('les envois vont du plus tôt au plus tard, et un délai « aucun » n’envoie rien', () => {
    const apercu = apercuDesEnvois({ ...DEFAUT, premier_rappel_minutes: 0, second_rappel_minutes: 30 }, GMT)
    expect(apercu.envois).toEqual([`Le jeudi 21 janvier à 09:30, ${GMT}`])
    expect(apercuDesEnvois({ ...DEFAUT, premier_rappel_minutes: 2880 }, GMT).envois[0])
      .toBe(`Le mardi 19 janvier à 10:00, ${GMT}`)
  })

  it('« 1er » pour le premier du mois', () => {
    expect(dateDeLApercu(Date.UTC(2027, 1, 1, 8, 5))).toBe('lundi 1er février à 08:05')
  })

  it.each([
    ['rappels coupés pour l’école', { actifs: false }, TEXTES_APERCU.desactives],
    ['aucun destinataire', { apprenants: false, enseignant: false }, TEXTES_APERCU.sansDestinataire],
    ['aucun délai', { premier_rappel_minutes: 0, second_rappel_minutes: 0 }, TEXTES_APERCU.sansRappel],
  ])('%s : l’aperçu dit qu’aucun courriel ne part', (_cas, changement, texte) => {
    expect(apercuDesEnvois({ ...DEFAUT, ...changement }, GMT)).toEqual({
      aucun: texte, envois: [], destinataires: '', facultatives: '',
    })
  })

  it('un seul destinataire, sans les séances facultatives', () => {
    const apercu = apercuDesEnvois({ ...DEFAUT, apprenants: false, facultatives: false }, GMT)
    expect(apercu.destinataires).toBe('Envoyé à l’enseignant, sauf aux personnes qui ont coupé leurs rappels.')
    expect(apercu.facultatives).toBe(TEXTES_APERCU.sansFacultatives)
  })
})

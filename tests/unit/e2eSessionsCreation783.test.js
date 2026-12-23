/**
 * #783, #784, #817 — les verdicts PURS du parcours E2E « créer une formation, puis une période »
 * (e2e/sessions-creation.mjs). Chaque verdict est vu VERT sur l'écran attendu et ROUGE sur l'écran d'avant, tel que
 * l'AVANT le montre : un verdict qui ne mord pas ne prouve rien.
 */
import { describe, it, expect } from 'vitest'
import {
  ECART_MAX, controlerLaBordure, controlerLaListeDesFormations, controlerLaPeriodeCreee, controlerLaReussite,
  controlerLesDatesBloquees, nomDeCapture,
} from '../../e2e/sessions-creation.mjs'

const SUCCES = 'Formation « OHADA » créée. Étape suivante : créez une période pour cette formation, ci-dessous.'

describe('controlerLaReussite', () => {
  it('vert : nommée, étape suivante, près du bouton', () => {
    expect(controlerLaReussite({ message: SUCCES, nom: 'OHADA', ecart: 120 })).toBeNull()
  })

  it('rouge : le « Programme créé. » d’avant, en haut de la page', () => {
    const defaut = controlerLaReussite({ message: 'Programme créé.', nom: 'OHADA', ecart: -900 })
    expect(defaut).toContain('ne nomme pas « OHADA »')
    expect(defaut).toContain('aucune étape suivante')
    expect(defaut).toContain(`900 px du bouton (max ${ECART_MAX})`)
  })

  it('rouge : aucun message, ou un écart non mesuré', () => {
    expect(controlerLaReussite({ message: '', nom: 'OHADA', ecart: null })).toBe('aucun message de réussite dans la section')
    expect(controlerLaReussite({ message: SUCCES, nom: 'OHADA', ecart: null })).toBe('écart au bouton non mesuré')
  })
})

describe('controlerLaListeDesFormations', () => {
  it('vert : listée et marquée', () => {
    expect(controlerLaListeDesFormations({ lignes: ['Alpha', 'OHADA\nNouvelle'], titre: 'OHADA' })).toBeNull()
  })

  it('rouge : absente (l’écran d’avant n’a pas de liste), ou sans la marque', () => {
    expect(controlerLaListeDesFormations({ lignes: [], titre: 'OHADA' })).toContain('absente')
    expect(controlerLaListeDesFormations({ lignes: ['OHADA'], titre: 'OHADA' })).toContain('sans la marque')
  })
})

describe('controlerLesDatesBloquees', () => {
  const bloque = { atteint: true, inactif: true, appels: 0, defaut: 'Le début ne peut pas précéder la clôture des inscriptions.' }

  it('vert : le clic reçu, rien ne part, le défaut dit', () => {
    expect(controlerLesDatesBloquees(bloque)).toBeNull()
  })

  it('rouge : l’écran d’avant envoie et attend le 422', () => {
    const defaut = controlerLesDatesBloquees({ atteint: true, inactif: false, appels: 1, defaut: '' })
    expect(defaut).toContain('1 POST /training-sessions')
    expect(defaut).toContain('n’est pas inactif')
    expect(defaut).toContain('aucun défaut dit sous « Début »')
  })

  it('un clic perdu ne prouve rien, même sans appel', () => {
    expect(controlerLesDatesBloquees({ ...bloque, atteint: false })).toContain('ne prouve rien')
  })
})

describe('controlerLaBordure', () => {
  it('vert : au jeton dans les deux thèmes', () => {
    expect(controlerLaBordure([
      { theme: 'clair', bordure: 'rgb(153, 27, 27)', attendue: 'rgb(153, 27, 27)', invalide: true },
      { theme: 'sombre', bordure: 'rgb(252, 165, 165)', attendue: 'rgb(252, 165, 165)', invalide: true },
    ])).toBeNull()
  })

  it('rouge : la bordure neutre d’avant, ou une saisie non marquée invalide', () => {
    expect(controlerLaBordure([{ theme: 'clair', bordure: 'rgb(229, 231, 235)', attendue: 'rgb(153, 27, 27)', invalide: true }]))
      .toBe('clair : bordure rgb(229, 231, 235), attendue rgb(153, 27, 27) (--error-text)')
    expect(controlerLaBordure([{ theme: 'sombre', bordure: '', attendue: 'x', invalide: false }])).toContain('n’est pas aria-invalid')
  })
})

describe('controlerLaPeriodeCreee', () => {
  const tete = { id: '9', nouvelle: true, tarif: 'Tarif : 150 000 FCFA (XOF)' }

  it('vert : en tête, marquée, tarif lisible (espace fine insécable de fr-FR)', () => {
    expect(controlerLaPeriodeCreee({ idCree: 9, premiere: tete })).toBeNull()
  })

  it('rouge : hors de la page 1 (l’écran d’avant), sans marque ni tarif', () => {
    const defaut = controlerLaPeriodeCreee({ idCree: 9, premiere: { id: '4', nouvelle: false, tarif: '' } })
    expect(defaut).toContain('la première carte est la période 4, pas 9')
    expect(defaut).toContain('sans la marque « Nouvelle »')
    expect(defaut).toContain('tarif absent')
  })

  it('rouge : rien de rendu, ou aucune carte', () => {
    expect(controlerLaPeriodeCreee({ idCree: undefined, premiere: tete })).toContain('aucune période rendue')
    expect(controlerLaPeriodeCreee({ idCree: 9, premiere: null })).toBe('aucune carte de période')
  })
})

it('les captures portent le même nom avant et après', () => {
  expect(nomDeCapture('formation_creee', 'clair', 'grand')).toBe('sessions/formation_creee_clair_grand.png')
})

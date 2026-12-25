/**
 * #883 — le pied d'événement du calendrier ne peut dire un refus sous son bouton que si sa fenêtre reste ouverte.
 * `UniversalCalendar` la fermait à TOUTE action. Une entrée en visio (démarrer, rejoindre) la garde ouverte pendant le
 * vol et sur un refus ; elle ne se ferme que sur une entrée réussie (la salle s'ouvre alors au premier plan).
 */
import { describe, it, expect } from 'vitest'
import { fermeLaFenetre, fermeApresLEntree } from '@/utils/actionsDuCalendrier'

describe('#883 — quelle action ferme la fenêtre de l’événement', () => {
  it.each(['startVisio', 'joinVisio'])('%s : la fenêtre reste ouverte (attente et refus sous le bouton)', (type) => {
    expect(fermeLaFenetre(type)).toBe(false)
  })

  it.each(['viewDetails', 'endVisio', 'activateVisio', 'hideSeance', 'startEvaluation', 'exportAttendance'])(
    '%s : la fenêtre se ferme, comme avant', (type) => {
      expect(fermeLaFenetre(type)).toBe(true)
    },
  )
})

describe('#883 — fermeture après une entrée en visio', () => {
  it('fin du vol sans refus : la fenêtre se ferme', () => {
    expect(fermeApresLEntree('Démarrage de la visio…', null, null)).toBe(true)
  })
  it('fin du vol sur un refus : elle reste, le refus est lu sous le bouton', () => {
    expect(fermeApresLEntree('Ouverture de la visio…', null, 'Refus.')).toBe(false)
  })
  it('pas de fin de vol (début, ou rien en cours) : rien ne change', () => {
    expect(fermeApresLEntree(null, 'Ouverture de la visio…', null)).toBe(false)
    expect(fermeApresLEntree(null, null, null)).toBe(false)
  })
})

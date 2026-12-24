/**
 * #816 — un 404 du heartbeat ne ferme plus la salle en silence (jumelle serveur lms_backend#1903).
 *
 * Selon le motif du 404 :
 * - `participation_closed` (la visio est en cours) : UN SEUL retour (`join`), la salle n'est pas touchée, le heartbeat
 *   repart, et une information le dit. Un retour qui ne tient pas (nouveau 404 avant tout signal réussi) ne se répète
 *   pas : la salle se ferme, avec un motif (condition de la superviseure : jamais de boucle) ;
 * - un motif d'état connu (`visio_ended`…) : la salle se ferme AVEC ce motif ;
 * - sans motif : la salle reste, la présence est dite « non suivie », et un retour se demande à la main.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'

const { notifyVisioInfo, notifyVisioWarning } = vi.hoisted(() => ({ notifyVisioInfo: vi.fn(), notifyVisioWarning: vi.fn() }))
vi.mock('@/services/visioFeedback', () => ({ notifyVisioInfo, notifyVisioWarning }))

import { useRetourDePresence, RETOUR_REUSSI, MOTIF_RETOUR } from '@/composables/useRetourDePresence'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

let rejoindre
let reprendre
let fermer

function presence() {
  return useRetourDePresence({ getSeanceId: () => 42, rejoindre, reprendre, fermer })
}

beforeEach(() => {
  rejoindre = vi.fn().mockResolvedValue({ success: true })
  reprendre = vi.fn()
  fermer = vi.fn()
  notifyVisioInfo.mockReset()
  notifyVisioWarning.mockReset()
})

describe('participation_closed — le retour discret', () => {
  it('rejoint une fois, relance le heartbeat, le dit, et ne ferme pas la salle', async () => {
    const p = presence()
    await p.surPerte(MOTIF_RETOUR)
    expect(MOTIF_RETOUR).toBe('participation_closed')
    expect(rejoindre).toHaveBeenCalledOnce()
    expect(rejoindre).toHaveBeenCalledWith(42)
    expect(reprendre).toHaveBeenCalledOnce()
    expect(notifyVisioInfo).toHaveBeenCalledWith(RETOUR_REUSSI)
    expect(RETOUR_REUSSI).toBe('Votre connexion a été interrompue : votre présence est de nouveau suivie.')
    expect(fermer).not.toHaveBeenCalled()
    expect(p.nonSuivie.value).toBe(false)
  })

  it('un retour qui ne tient pas ne se répète pas : 2e 404 sans signal réussi entre les deux → la salle se ferme, avec un motif', async () => {
    const p = presence()
    await p.surPerte(MOTIF_RETOUR)
    await p.surPerte(MOTIF_RETOUR)
    expect(rejoindre).toHaveBeenCalledOnce()
    expect(fermer).toHaveBeenCalledOnce()
    expect(notifyVisioWarning).toHaveBeenCalledWith(ERROR_MESSAGES.presenceNonRetablie)
  })

  it('un retour qui a tenu (un signal réussi) laisse sa chance à la coupure suivante', async () => {
    const p = presence()
    await p.surPerte(MOTIF_RETOUR)
    p.surSignal()
    await p.surPerte(MOTIF_RETOUR)
    expect(rejoindre).toHaveBeenCalledTimes(2)
    expect(fermer).not.toHaveBeenCalled()
  })

  it('deux 404 simultanés ne lancent qu’un seul retour', async () => {
    let finir
    rejoindre.mockReturnValue(new Promise((r) => { finir = r }))
    const p = presence()
    const a = p.surPerte(MOTIF_RETOUR)
    const b = p.surPerte(MOTIF_RETOUR)
    finir({ success: true })
    await Promise.all([a, b])
    expect(rejoindre).toHaveBeenCalledOnce()
  })

  it('un retour refusé ferme la salle avec le motif du refus', async () => {
    rejoindre.mockResolvedValue({ success: false, reason: 'seance_past' })
    const p = presence()
    await p.surPerte(MOTIF_RETOUR)
    expect(reprendre).not.toHaveBeenCalled()
    expect(fermer).toHaveBeenCalledOnce()
    expect(notifyVisioWarning).toHaveBeenCalledWith(ERROR_MESSAGES.seancePassee)
  })

  it('un retour en erreur (réseau, 409…) ferme la salle avec un motif, jamais en silence', async () => {
    rejoindre.mockRejectedValue(Object.assign(new Error('x'), { userMessage: 'Cette séance est passée.' }))
    const p = presence()
    await p.surPerte(MOTIF_RETOUR)
    expect(fermer).toHaveBeenCalledOnce()
    expect(notifyVisioWarning).toHaveBeenCalledWith('Cette séance est passée.')
  })
})

describe('un motif d’état connu — la salle se ferme, en le disant', () => {
  it.each([
    ['visio_ended', 'visioEnded'],
    ['visio_not_started', 'visioNotStarted'],
    ['visio_not_enabled', 'visioNotEnabled'],
  ])('%s : fermeture et message du catalogue, sans retour', async (reason, cle) => {
    const p = presence()
    await p.surPerte(reason)
    expect(rejoindre).not.toHaveBeenCalled()
    expect(fermer).toHaveBeenCalledOnce()
    expect(notifyVisioWarning).toHaveBeenCalledWith(ERROR_MESSAGES[cle])
  })
})

describe('sans motif — jamais en silence, la salle reste', () => {
  it('la présence est dite non suivie ; ni fermeture, ni retour automatique', async () => {
    const p = presence()
    await p.surPerte(null)
    expect(p.nonSuivie.value).toBe(true)
    expect(fermer).not.toHaveBeenCalled()
    expect(rejoindre).not.toHaveBeenCalled()
  })

  it('« Revenir dans le cours » rejoint, et la présence est de nouveau suivie', async () => {
    const p = presence()
    await p.surPerte(null)
    await p.revenir()
    expect(rejoindre).toHaveBeenCalledOnce()
    expect(reprendre).toHaveBeenCalledOnce()
    expect(p.nonSuivie.value).toBe(false)
  })

  it('oublier (sortie de la salle) efface l’état', async () => {
    const p = presence()
    await p.surPerte(null)
    p.oublier()
    expect(p.nonSuivie.value).toBe(false)
  })
})

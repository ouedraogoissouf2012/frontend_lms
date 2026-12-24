/**
 * #897 — `useJitsiRoom.executer` : la frontière unique avec l'IFrame API transmet une commande de modération telle
 * quelle. Vérifié contre l'API de la version déployée (`stable/jitsi-meet_11146`, modules/API/API.js) :
 * `'toggle-moderation': (enabled, mediaType)` et `'set-follow-me': (value, recorderOnly)`.
 */
import { describe, it, expect } from 'vitest'
import { ROOM, mountRoom } from '../../../tests/helpers/fakeJitsiApi'

describe('useJitsiRoom — executer (#897)', () => {
  it('transmet la commande et ses arguments, tels quels', async () => {
    const { room, last } = mountRoom()
    await room.mount({ ...ROOM, parentNode: document.createElement('div') })

    expect(room.executer('toggleModeration', true, 'audio')).toBe(true)
    expect(room.executer('setFollowMe', true, true)).toBe(true)

    expect(last().commands).toEqual([
      { name: 'toggleModeration', args: [true, 'audio'] },
      { name: 'setFollowMe', args: [true, true] },
    ])
  })

  it('refuse avant le montage : aucune salle, aucun ordre', () => {
    const { room, instances } = mountRoom()

    expect(room.executer('toggleModeration', true, 'audio')).toBe(false)
    expect(instances).toHaveLength(0)
  })

  it('refuse après la fermeture de la salle', async () => {
    const { room, last } = mountRoom()
    await room.mount({ ...ROOM, parentNode: document.createElement('div') })
    const salle = last()
    room.dispose()

    expect(room.executer('setFollowMe', false, true)).toBe(false)
    expect(salle.commands).toEqual([])
  })
})

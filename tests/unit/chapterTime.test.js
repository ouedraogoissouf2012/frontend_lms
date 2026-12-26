/**
 * #913 (D1) — l'écriture du temps d'un chapitre survit à la fermeture de l'onglet : `fetch` keepalive, sur la route
 * réelle du serveur (`POST /chapters/{id}/time`), Bearer du magasin d'authentification. Émise SANS attente : à
 * `pagehide`, la requête doit partir avant que la page ne soit détruite.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'

const { tokenRef } = vi.hoisted(() => ({ tokenRef: { value: 'TOK' } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ token: tokenRef.value }) }))
vi.mock('@/constants/http', () => ({ apiBaseUrl: () => 'http://api.test/api', API_TIMEOUT_MS: 30000 }))

import { envoyerTempsDeChapitre } from '@/services/chapterTime'

describe('services/chapterTime (#913 D1)', () => {
  beforeEach(() => {
    tokenRef.value = 'TOK'
    global.fetch = vi.fn(() => Promise.resolve({ ok: true }))
  })

  it('POST keepalive sur /api/chapters/:id/time, Bearer, le temps en secondes dans le corps', () => {
    expect(envoyerTempsDeChapitre(7, 12)).toBe(true)
    expect(global.fetch).toHaveBeenCalledTimes(1)
    const [url, options] = global.fetch.mock.calls[0]
    expect(url).toBe('http://api.test/api/chapters/7/time')
    expect(options).toMatchObject({
      method: 'POST',
      keepalive: true,
      headers: { Authorization: 'Bearer TOK', 'Content-Type': 'application/json', Accept: 'application/json' },
    })
    expect(JSON.parse(options.body)).toEqual({ time_spent_seconds: 12 })
  })

  it('une ouverture s’écrit à 0 seconde : le corps porte 0, pas un champ absent', () => {
    envoyerTempsDeChapitre(3, 0)
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({ time_spent_seconds: 0 })
  })

  it('émise de façon synchrone : la requête est partie au retour de l’appel, sans attendre sa réponse', () => {
    global.fetch = vi.fn(() => new Promise(() => {}))
    expect(envoyerTempsDeChapitre(1, 9)).toBe(true)
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  it('sans jeton : rien n’est émis, et l’appelant le sait', () => {
    tokenRef.value = null
    expect(envoyerTempsDeChapitre(1, 9)).toBe(false)
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('un refus réseau après l’émission ne remonte pas : aucune promesse rejetée laissée sans prise', async () => {
    // Une promesse rejetée sans prise fait échouer le lancement Vitest (« unhandled rejection ») : ce test le garde.
    const journal = vi.spyOn(console, 'warn').mockImplementation(() => {})
    global.fetch = vi.fn(() => Promise.reject(new Error('network')))
    expect(envoyerTempsDeChapitre(1, 9)).toBe(true)
    await new Promise((fin) => setTimeout(fin, 0))
    expect(journal).toHaveBeenCalled()
    journal.mockRestore()
  })

  it('fetch qui lève sur-le-champ : rien n’est émis, l’appelant le sait', () => {
    global.fetch = vi.fn(() => { throw new TypeError('keepalive refusé') })
    expect(envoyerTempsDeChapitre(1, 9)).toBe(false)
  })
})

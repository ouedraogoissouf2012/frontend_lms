/**
 * front#956 (lms_backend#1913, recette T56, décision du user du 01/01/2027) : « Rester connecté ».
 *
 * - Sans la case (le défaut) : RIEN ne change, la session vit dans l'onglet (sessionStorage) ; un nouvel onglet n'y a
 *   pas accès, un poste partagé reste sûr.
 * - Case cochée : la session est gardée entre les onglets et après fermeture, sur cet appareil (localStorage).
 * - La déconnexion efface les deux.
 *
 * Même montage que auth.test.js : l'instance axios est doublée (aucun réseau), le cache neutralisé.
 */
import { setActivePinia, createPinia } from 'pinia'
import { describe, it, expect, beforeEach, vi } from 'vitest'

const { mockPost, mockGet } = vi.hoisted(() => ({ mockPost: vi.fn(), mockGet: vi.fn() }))

vi.mock('@/services/api', async (importActual) => {
  const actual = await importActual()
  return { ...actual, default: { post: mockPost, get: mockGet }, revokeSession: vi.fn(() => Promise.resolve()) }
})
vi.mock('@/services/cache', () => ({ clearAllCache: vi.fn() }))

import { useAuthStore } from '@/stores/auth'
import { auth as authFacade } from '@/services/api'

const LOGIN_RESPONSE = {
  success: true,
  data: { token: 'tok-956', user: { id: 7, name: 'Awa', role: 'superAdmin' } },
  meta: { institution: 'esi', institution_name: 'ESI Ouaga' },
}
const CLES = ['token', 'user', 'meta', 'institution']
const lu = (stockage) => Object.fromEntries(CLES.map((k) => [k, stockage.getItem(k)]))

beforeEach(() => {
  setActivePinia(createPinia())
  sessionStorage.clear()
  localStorage.clear()
  mockPost.mockReset()
  mockGet.mockReset()
  mockPost.mockResolvedValue(LOGIN_RESPONSE)
})

describe('#956 — sans la case, la session reste dans l’onglet', () => {
  it('login sans option : sessionStorage seul, rien dans localStorage', async () => {
    await useAuthStore().login('awa', 'secret')

    expect(sessionStorage.getItem('token')).toBe('tok-956')
    expect(Object.values(lu(localStorage))).toEqual([null, null, null, null])
    expect(localStorage.getItem('rester_connecte')).toBeNull()
  })

  it('une session gardée auparavant est effacée par une connexion SANS la case (poste partagé)', async () => {
    await useAuthStore().login('awa', 'secret', { resterConnecte: true })
    setActivePinia(createPinia())

    await useAuthStore().login('awa', 'secret', { resterConnecte: false })

    expect(Object.values(lu(localStorage))).toEqual([null, null, null, null])
    expect(localStorage.getItem('rester_connecte')).toBeNull()
    expect(sessionStorage.getItem('token')).toBe('tok-956')
  })

  it('un nouvel onglet (store neuf, sessionStorage vide) n’est PAS connecté', async () => {
    await useAuthStore().login('awa', 'secret')
    sessionStorage.clear() // un nouvel onglet n'hérite pas du sessionStorage
    setActivePinia(createPinia())

    expect(useAuthStore().isAuthenticated).toBe(false)
  })
})

describe('#956 — case cochée, la session est gardée sur l’appareil', () => {
  it('login avec resterConnecte : les 4 clés dans localStorage, marquées ; rien dans sessionStorage', async () => {
    await useAuthStore().login('awa', 'secret', { resterConnecte: true })

    expect(lu(localStorage)).toEqual({
      token: 'tok-956',
      user: JSON.stringify(LOGIN_RESPONSE.data.user),
      meta: JSON.stringify(LOGIN_RESPONSE.meta),
      institution: 'esi',
    })
    expect(localStorage.getItem('rester_connecte')).toBe('1')
    expect(Object.values(lu(sessionStorage))).toEqual([null, null, null, null])
  })

  it('un nouvel onglet (store neuf, sessionStorage vide) est connecté, avec son école', async () => {
    await useAuthStore().login('awa', 'secret', { resterConnecte: true })
    sessionStorage.clear()
    setActivePinia(createPinia())

    const store = useAuthStore()
    expect(store.isAuthenticated).toBe(true)
    expect(store.token).toBe('tok-956')
    expect(store.currentUser).toEqual(LOGIN_RESPONSE.data.user)
    expect(store.institutionSlug).toBe('esi')
  })

  it('un jeton sans marque dans localStorage ne connecte personne (jamais d’héritage d’un ancien stockage)', () => {
    localStorage.setItem('token', 'tok-orphelin')
    setActivePinia(createPinia())

    expect(useAuthStore().isAuthenticated).toBe(false)
  })

  it('le profil modifié et l’école choisie vont dans le stockage de la session (localStorage)', async () => {
    const store = useAuthStore()
    await store.login('awa', 'secret', { resterConnecte: true })

    store.mettreAJourProfil({ name: 'Awa K.', phone: '0700' })
    store.setInstitution('autre-ecole')

    expect(JSON.parse(localStorage.getItem('user')).name).toBe('Awa K.')
    expect(localStorage.getItem('institution')).toBe('autre-ecole')
    expect(sessionStorage.getItem('user')).toBeNull()
  })

  it('la façade api.js transmet l’option au store', async () => {
    await authFacade.login('awa', 'secret', { resterConnecte: true })

    expect(localStorage.getItem('token')).toBe('tok-956')
  })
})

describe('#956 — la déconnexion efface la session partout', () => {
  it.each([true, false])('resterConnecte=%s : plus rien dans localStorage ni sessionStorage', async (resterConnecte) => {
    const store = useAuthStore()
    await store.login('awa', 'secret', { resterConnecte })

    store.logout()

    expect(Object.values(lu(localStorage))).toEqual([null, null, null, null])
    expect(Object.values(lu(sessionStorage))).toEqual([null, null, null, null])
    expect(localStorage.getItem('rester_connecte')).toBeNull()
    setActivePinia(createPinia())
    expect(useAuthStore().isAuthenticated).toBe(false)
  })
})

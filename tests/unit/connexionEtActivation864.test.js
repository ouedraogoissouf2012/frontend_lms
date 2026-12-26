/**
 * #864 (recette du 22/12, C01 à C04, T55) — la page de connexion et l'activation du compte.
 *
 * - C01 : le titre « KLASSCI – Espace de cours en ligne » ; le champ « Identifiant ou adresse e-mail ».
 * - C02 : deux entrées distinctes, « Activer mon compte » (`/activer-mon-compte`) et « Mot de passe oublié »
 *   (`/forgot-password`), à la place de la phrase qui mêlait les deux parcours. `/activer-mon-compte` est la page
 *   « Mot de passe oublié » dans son parcours d'activation : même demande au serveur, qui renvoie un lien
 *   d'ACTIVATION à un compte en attente (lms_backend `EnvoyerLeLienDeReinitialisation`, #1883). Un lien d'activation
 *   mort offre « Recevoir un nouveau lien d'activation ».
 * - C03 : « Demander un espace pour mon école », à part des entrées des membres invités.
 * - T55 : « Afficher / Masquer » sur le mot de passe ET sur sa confirmation, à l'activation.
 * - C04 (non reproduit, deux causes fermées) : une session sans compte (jeton seul) ne renvoie plus une page publique
 *   vers la connexion, elle est purgée ; un module périmé après un déploiement recharge la page visée, une fois.
 */
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const isAuthenticated = vi.fn(() => false)
const getUser = vi.fn(() => null)
const logout = vi.fn()
vi.mock('@/services/api', () => ({
  auth: { isAuthenticated: () => isAuthenticated(), getUser: () => getUser(), logout: (...a) => logout(...a), login: vi.fn(), getMeta: vi.fn() },
}))
let route = { params: { token: 'jeton-fictif' }, meta: {} }
vi.mock('vue-router', () => ({ useRoute: () => route }))
const apercuDActivation = vi.fn()
vi.mock('@/services/activation', () => ({ activateAccount: vi.fn(), apercuDActivation: (...a) => apercuDActivation(...a) }))
const requestLink = vi.fn()
vi.mock('@/composables/usePasswordReset', async () => {
  const { ref } = await import('vue')
  return {
    usePasswordReset: () => ({
      loading: ref(false), error: ref(''), notice: ref(''), noticeTone: ref(''), institutions: ref([{ slug: 'ecole', name: 'École' }]),
      loadInstitutions: vi.fn(async () => {}), requestLink: (...a) => requestLink(...a),
    }),
  }
})

import Login from '@/views/Login.vue'
import ForgotPassword from '@/views/ForgotPassword.vue'
import ActivateAccount from '@/views/ActivateAccount.vue'
import { coreRoutes } from '@/router/routes/core.routes'
import { navigationGuard } from '@/router/guards'
import { MODULE_PERIME, rechargerSurModulePerime } from '@/router/rechargement'

const LIEN = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const monter = (vue) => mount(vue, { global: { stubs: { 'router-link': LIEN, RouterLink: LIEN }, mocks: { $router: { push: vi.fn() } } } })
const liens = (w, selecteur) => w.findAll(`${selecteur} a`).map((a) => [a.text(), a.attributes('href')])

beforeEach(() => {
  route = { params: { token: 'jeton-fictif' }, meta: {} }
  apercuDActivation.mockReset()
  requestLink.mockReset()
  logout.mockReset()
  isAuthenticated.mockReturnValue(false)
  getUser.mockReturnValue(null)
})

describe('#864 — C01 : le titre et le champ d’identifiant', () => {
  it('« KLASSCI – Espace de cours en ligne », « Identifiant ou adresse e-mail »', () => {
    const w = monter(Login)
    expect(w.find('h1').text()).toBe('KLASSCI – Espace de cours en ligne')
    expect(w.find('label[for="username"]').text()).toBe('Identifiant ou adresse e-mail')
  })
})

describe('#864 — C02 et C03 : deux parcours distincts, et la demande d’une école à part', () => {
  it('« Activer mon compte » et « Mot de passe oublié », deux entrées ; la phrase mêlée a disparu', () => {
    const w = monter(Login)
    expect(liens(w, '[data-test="acces-membres"]')).toEqual([
      ['Activer mon compte', '/activer-mon-compte'],
      ['Mot de passe oublié', '/forgot-password'],
    ])
    expect(w.find('[data-test="premiere-connexion"]').exists()).toBe(false)
    expect(w.text()).not.toContain('Première connexion')
  })

  it('« Demander un espace pour mon école », hors des entrées des membres', () => {
    const w = monter(Login)
    expect(liens(w, '[data-test="demande-espace-ecole"]')).toEqual([['Demander un espace pour mon école', '/ouvrir-une-ecole']])
    expect(w.find('[data-test="acces-membres"]').text()).not.toContain('école')
    expect(w.text()).not.toContain('Ouvrir une école')
  })
})

describe('#864 — C02 : /activer-mon-compte, la page « Mot de passe oublié » dans son parcours d’activation', () => {
  it('une route publique (guest), même vue, parcours `activation`', () => {
    const activer = coreRoutes.find((r) => r.path === '/activer-mon-compte')
    const oublie = coreRoutes.find((r) => r.path === '/forgot-password')
    expect(activer?.meta).toMatchObject({ guest: true, title: 'Activer mon compte', parcours: 'activation' })
    expect(String(activer.component)).toBe(String(oublie.component))
  })

  it('« Activer mon compte » : son titre, son bouton, la MÊME demande au serveur', async () => {
    route = { params: {}, meta: { parcours: 'activation' } }
    const w = monter(ForgotPassword)
    expect(w.find('h1').text()).toBe('Activer mon compte')
    expect(w.find('button[type="submit"]').text()).toBe('Recevoir un lien d’activation')
    await w.find('#institution').setValue('ecole')
    await w.find('#email').setValue('invite@ecole.test')
    await w.find('form').trigger('submit')
    expect(requestLink).toHaveBeenCalledWith('ecole', 'invite@ecole.test')
  })

  it('sans parcours, la page « Mot de passe oublié » reste ce qu’elle était', () => {
    const w = monter(ForgotPassword)
    expect(w.find('h1').text()).toBe('Mot de passe oublié')
    expect(w.find('button[type="submit"]').text()).toBe('Envoyer le lien')
  })
})

describe('#864 — un lien d’activation mort offre un nouveau lien d’activation', () => {
  it('410 : « Recevoir un nouveau lien d’activation », puis « Mot de passe oublié »', async () => {
    apercuDActivation.mockRejectedValue({ response: { status: 410, data: { success: false } } })
    const w = monter(ActivateAccount)
    await flushPromises()
    expect(liens(w, '[role="alert"]')).toEqual([
      ['Recevoir un nouveau lien d’activation', '/activer-mon-compte'],
      ['Mot de passe oublié', '/forgot-password'],
    ])
  })
})

describe('#864 — T55 : « Afficher / Masquer » sur les deux mots de passe de l’activation', () => {
  it('chaque champ a son bouton ; l’un ne montre pas l’autre', async () => {
    apercuDActivation.mockResolvedValue({ success: true, data: { name: 'Awa Fictive', role: 'etudiant' } })
    const w = monter(ActivateAccount)
    await flushPromises()
    const [mdp, confirmation] = [w.find('#password'), w.find('#password_confirmation')]
    const [voirMdp, voirConfirmation] = [w.find('[data-test="afficher-mot-de-passe"]'), w.find('[data-test="afficher-confirmation"]')]
    expect([mdp.attributes('type'), confirmation.attributes('type')]).toEqual(['password', 'password'])
    expect([voirMdp.attributes('aria-label'), voirConfirmation.attributes('aria-label')]).toEqual(['Afficher le mot de passe', 'Afficher la confirmation'])

    await voirMdp.trigger('click')
    expect([mdp.attributes('type'), confirmation.attributes('type')]).toEqual(['text', 'password'])
    expect([voirMdp.attributes('aria-label'), voirMdp.attributes('aria-pressed')]).toEqual(['Masquer le mot de passe', 'true'])

    await voirConfirmation.trigger('click')
    await voirMdp.trigger('click')
    expect([mdp.attributes('type'), confirmation.attributes('type')]).toEqual(['password', 'text'])
    expect(voirConfirmation.attributes('aria-label')).toBe('Masquer la confirmation')
    // Des boutons du formulaire qui ne le soumettent pas.
    expect([voirMdp.attributes('type'), voirConfirmation.attributes('type')]).toEqual(['button', 'button'])
  })
})

describe('#864 — C04 : une page publique s’ouvre au premier clic', () => {
  const vers = (chemin) => ({ meta: { guest: true }, name: chemin, path: chemin, fullPath: chemin })

  it('un jeton sans compte (session cassée) : la session est purgée et la page publique s’ouvre', () => {
    isAuthenticated.mockReturnValue(true)
    getUser.mockReturnValue(null)
    const next = vi.fn()
    navigationGuard(vers('/ouvrir-une-ecole'), vers('/login'), next)
    expect(logout).toHaveBeenCalledTimes(1)
    expect(next).toHaveBeenCalledWith()
    expect(next).not.toHaveBeenCalledWith('/login')
  })

  it('une session entière garde sa règle : la page publique renvoie au tableau de bord', () => {
    isAuthenticated.mockReturnValue(true)
    getUser.mockReturnValue({ id: 1, role: 'admin' })
    const next = vi.fn()
    navigationGuard(vers('/ouvrir-une-ecole'), vers('/login'), next)
    expect(logout).not.toHaveBeenCalled()
    expect(next).toHaveBeenCalledWith('/admin/dashboard')
  })

  it('un module périmé (déploiement) : la page visée est rechargée, UNE fois', () => {
    const memoire = new Map()
    const stockage = { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, v) }
    const assign = vi.fn()
    const erreur = new TypeError('Failed to fetch dynamically imported module: /assets/SchoolRequest-1a2b.js')
    expect(MODULE_PERIME.test(erreur.message)).toBe(true)
    expect(rechargerSurModulePerime(erreur, vers('/ouvrir-une-ecole'), { stockage, location: { assign } })).toBe(true)
    expect(assign).toHaveBeenCalledWith('/ouvrir-une-ecole')
    // Une seconde fois sur la même page : pas de boucle de rechargement.
    expect(rechargerSurModulePerime(erreur, vers('/ouvrir-une-ecole'), { stockage, location: { assign } })).toBe(false)
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it('toute autre erreur de navigation ne recharge rien', () => {
    const assign = vi.fn()
    const stockage = { getItem: () => null, setItem: vi.fn() }
    expect(rechargerSurModulePerime(new Error('Navigation cancelled'), vers('/login'), { stockage, location: { assign } })).toBe(false)
    expect(assign).not.toHaveBeenCalled()
  })
})

/**
 * #788 (lms#1883) : la page d'activation LIT l'aperçu du lien à l'ouverture (`POST /activation/apercu`, sans le
 * consommer) :
 *   - elle dit à quel compte le lien ouvre l'accès : « Votre compte enseignant à l'école X. » ;
 *   - un lien mort (410 : inconnu, consommé ou périmé) est dit AVANT que la personne tape son mot de passe ;
 *   - tout autre échec de l'aperçu (429, réseau) laisse la page telle qu'avant : l'activation tranchera.
 * La page de connexion dit où passe une première connexion : la connexion d'un compte en attente reçoit le même refus
 * qu'une adresse inconnue (rien ne révèle qu'il attend).
 */
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

vi.mock('@/services/api', () => ({
  auth: { isAuthenticated: () => false, getUser: () => null, logout: vi.fn(), login: vi.fn(), getMeta: vi.fn() },
}))
let jeton = 'jeton-fictif'
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { token: jeton } }) }))
const activateAccount = vi.fn()
const apercuDActivation = vi.fn()
vi.mock('@/services/activation', () => ({
  activateAccount: (...a) => activateAccount(...a),
  apercuDActivation: (...a) => apercuDActivation(...a),
}))

import ActivateAccount from '@/views/ActivateAccount.vue'
import Login from '@/views/Login.vue'

// Une erreur telle que la pose l'intercepteur d'api.js : la réponse ET le texte du catalogue.
const echec = (status, userMessage) => ({ response: { status, data: { success: false, message: 'Texte serveur' } }, userMessage })

async function ouvrir() {
  const w = mount(ActivateAccount, { global: { stubs: { 'router-link': { template: '<a href="/forgot-password"><slot /></a>' } } } })
  await flushPromises()
  return w
}

beforeEach(() => {
  activateAccount.mockReset()
  apercuDActivation.mockReset()
  jeton = 'jeton-fictif'
})

describe('#788 — l’aperçu du lien, lu à l’ouverture', () => {
  it('le jeton de l’URL de la PAGE part à l’aperçu ; rien n’est activé', async () => {
    apercuDActivation.mockResolvedValue({ data: { ecole: 'École Fictive', role: 'enseignant' } })
    await ouvrir()
    expect(apercuDActivation.mock.calls).toEqual([['jeton-fictif']])
    expect(activateAccount).not.toHaveBeenCalled()
  })

  it.each([
    [{ ecole: 'École Fictive', role: 'enseignant' }, 'Votre compte enseignant à l\'école École Fictive.'],
    [{ ecole: 'École Fictive', role: 'etudiant' }, 'Votre compte étudiant à l\'école École Fictive.'],
    [{ ecole: null, role: 'coordinateur' }, 'Votre compte coordinateur.'],
  ])('%j : « %s »', async (data, texte) => {
    apercuDActivation.mockResolvedValue({ data })
    const w = await ouvrir()
    expect(w.find('[data-test="apercu-compte"]').text()).toBe(texte)
    expect(w.find('#password').exists()).toBe(true)
  })

  it('un rôle illisible ou une réponse vide : rien n’est inventé', async () => {
    apercuDActivation.mockResolvedValue({ data: { ecole: 'École Fictive', role: 'inconnu' } })
    expect((await ouvrir()).find('[data-test="apercu-compte"]').exists()).toBe(false)
    apercuDActivation.mockResolvedValue({ data: null })
    expect((await ouvrir()).find('[data-test="apercu-compte"]').exists()).toBe(false)
  })

  it('410 : le lien mort est dit AVANT toute saisie — texte neutre, « Mot de passe oublié », plus de formulaire', async () => {
    apercuDActivation.mockRejectedValue(echec(410, ERROR_MESSAGES.gone))
    const w = await ouvrir()
    expect(w.find('#password').exists()).toBe(false)
    expect(w.text()).toContain(ERROR_MESSAGES.gone)
    expect(w.find('a[href="/forgot-password"]').exists()).toBe(true)
    expect(activateAccount).not.toHaveBeenCalled()
  })

  it.each([[429], [500]])('%i à l’aperçu : la page reste celle d’avant, le formulaire est offert', async (statut) => {
    apercuDActivation.mockRejectedValue(echec(statut, 'x'))
    const w = await ouvrir()
    expect(w.find('#password').exists()).toBe(true)
    expect(w.find('[data-test="apercu-compte"]').exists()).toBe(false)
  })

  it('sans réponse (réseau) à l’aperçu : idem', async () => {
    apercuDActivation.mockRejectedValue(new Error('Network Error'))
    expect((await ouvrir()).find('#password').exists()).toBe(true)
  })

  it('sans jeton dans l’URL : aucun aperçu demandé', async () => {
    jeton = ''
    await ouvrir()
    expect(apercuDActivation).not.toHaveBeenCalled()
  })
})

// #864 (recette du 22/12, C02 ; modification DÉCLARÉE) : la phrase « Première connexion ? … » mêlait deux parcours ;
// la page offre deux entrées, « Activer mon compte » et « Mot de passe oublié » (tests/unit/connexionEtActivation864).
describe('#788 — la page de connexion dit où passe une première connexion', () => {
  it('« Activer mon compte », distinct de « Mot de passe oublié »', () => {
    const w = mount(Login, { global: { stubs: { 'router-link': { props: ['to'], template: '<a :href="to"><slot /></a>' } }, mocks: { $router: { push: vi.fn() } } } })
    expect(w.findAll('[data-test="acces-membres"] a').map((a) => [a.text(), a.attributes('href')]))
      .toEqual([['Activer mon compte', '/activer-mon-compte'], ['Mot de passe oublié', '/forgot-password']])
  })
})

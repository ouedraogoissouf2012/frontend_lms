/**
 * lms_backend#1936 (P9), consigne de la superviseure : la page du lien « Ne plus recevoir les rappels de séance »
 * n'écrit RIEN à son ouverture. Un antivirus qui ouvre le lien, même en exécutant la page, ne coupe pas les rappels.
 * Le clic sur « Désactiver les rappels de séance » poste ; « Réactiver les rappels » supprime. La signature et
 * l'échéance partent telles que le lien les porte ; un lien incomplet ne part pas.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ post: vi.fn(), del: vi.fn(), route: { params: {}, query: {} }, user: null }))

vi.mock('@/services/api', () => ({
  default: { post: (...a) => h.post(...a), delete: (...a) => h.del(...a) },
  auth: { getUser: () => h.user },
}))
vi.mock('vue-router', () => ({ useRoute: () => h.route }))

import RappelsDesabonnement from '@/views/RappelsDesabonnement.vue'
import { TEXTES_DESABONNEMENT } from '@/composables/useDesabonnementParLien'

const LIEN = { expires: '1800000000', signature: 'abc123' }
const ok = (valeur) => Promise.resolve({ success: true, data: { rappels_de_seance: valeur } })
const refus = (status) => Promise.reject(Object.assign(new Error(String(status)), { response: { status } }))

async function ouvrir(params = { compte: '42' }, query = LIEN) {
  h.route = { params, query }
  const w = mount(RappelsDesabonnement, { global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  return w
}

describe('La page du lien de désabonnement (lms#1936)', () => {
  beforeEach(() => { h.post.mockReset(); h.del.mockReset(); h.user = null })

  it('n’écrit rien à son ouverture : aucun POST, aucun DELETE', async () => {
    const w = await ouvrir()
    expect(h.post).not.toHaveBeenCalled()
    expect(h.del).not.toHaveBeenCalled()
    expect(w.text()).toContain('Désactiver les rappels de séance')
  })

  it('le clic coupe les rappels par le lien signé, tel quel, puis propose de les réactiver', async () => {
    h.post.mockReturnValue(ok(false))
    h.del.mockReturnValue(ok(true))
    const w = await ouvrir()

    await w.find('button').trigger('click')
    await flushPromises()
    expect(h.post).toHaveBeenCalledWith('/rappels/desabonnement/42', null, { params: LIEN })
    expect(w.text()).toContain('Rappels de séance désactivés')

    await w.find('button').trigger('click')
    await flushPromises()
    expect(h.del).toHaveBeenCalledWith('/rappels/desabonnement/42', { params: LIEN })
    expect(w.text()).toContain('Rappels de séance réactivés')
  })

  it('un lien refusé par le serveur (403) est dit invalide', async () => {
    h.post.mockImplementation(() => refus(403))
    const w = await ouvrir()
    await w.find('button').trigger('click')
    await flushPromises()
    expect(w.text()).toContain(TEXTES_DESABONNEMENT.lienInvalide)
    expect(w.find('button').exists()).toBe(false)
  })

  it('un compte supprimé (404) est dit introuvable', async () => {
    h.post.mockImplementation(() => refus(404))
    const w = await ouvrir()
    await w.find('button').trigger('click')
    await flushPromises()
    expect(w.text()).toContain(TEXTES_DESABONNEMENT.compteIntrouvable)
  })

  it('un lien incomplet ne part pas', async () => {
    const w = await ouvrir({ compte: '42' }, { expires: '1800000000' })
    expect(w.text()).toContain(TEXTES_DESABONNEMENT.lienInvalide)
    expect(w.find('button').exists()).toBe(false)
    expect(h.post).not.toHaveBeenCalled()
  })

  it('mène aux Paramètres du rôle connecté, sinon à la connexion', async () => {
    expect((await ouvrir()).text()).toContain('Se connecter')
    h.user = { role: 'etudiant' }
    expect((await ouvrir()).text()).toContain('Ouvrir mes paramètres')
  })
})

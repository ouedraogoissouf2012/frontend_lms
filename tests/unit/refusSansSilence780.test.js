/**
 * #780 — un refus de demande n'échoue plus en silence (remarque n° 3 du test de bout en bout du 12/12 : « quand je
 * clique « Refuser », elle doit disparaître, mais je remarque toujours sa présence »).
 *
 * Mesuré en production : deux `POST /api/admin/school-requests/3/refuse` en 422 (motif de moins de 10 caractères,
 * RefuseSchoolRequestRequest.php:30), la demande toujours en attente, et RIEN à l'écran près de l'action.
 *
 * Ce que ces tests tiennent (règles R1 à R4 de src/components/ui/README.md) :
 * - R1 : la règle est affichée, le bouton reste inactif tant qu'elle n'est pas tenue, et AUCUN appel ne part ;
 * - R2 : un 422 du serveur s'affiche SOUS le champ ; ce qui n'est d'aucun champ, dans l'alerte de la fenêtre ;
 * - R3 : un refus réussi se dit là où va le focus (près du titre), en nommant l'école ;
 * - R4 : la règle se compte comme le serveur la compte (texte élagué, en caractères).
 *
 * Le service est simulé ; le composable, les composants et le gabarit sont les vrais.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'

vi.mock('@/composables/useToast', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }))
vi.mock('@/composables/useConfirm', () => ({ useConfirm: () => ({ confirm: vi.fn(async () => true) }) }))
const list = vi.fn()
const validate = vi.fn()
const refuse = vi.fn()
vi.mock('@/services/schoolRequests', () => ({
  schoolRequestsService: {
    list: (...a) => list(...a),
    // #781 : la section « Demandes traitées » lit son statut ; elle reste vide ici.
    traitees: async () => ({ success: true, data: [], meta: { current_page: 1, last_page: 1, total: 0 } }),
    validate: (...a) => validate(...a),
    refuse: (...a) => refuse(...a),
  },
}))

import AdminSchoolRequests from '@/views/admin/AdminSchoolRequests.vue'
import { useAdminSchoolRequests, MOTIF_REFUS } from '@/composables/useAdminSchoolRequests'

const MOTIF_VALIDE = 'Dossier incomplet pour ouvrir.'
const MESSAGE_DU_SERVEUR = 'Un motif de quelques mots évitera un second dossier identique.'
/** Le 422 tel que l'intercepteur d'api.js le rend : message agrégé, erreurs par champ. */
const rejet422 = (fieldErrors) => Object.assign(new Error('HTTP 422'), { userMessage: 'agrégé', fieldErrors })
const rejet500 = () => Object.assign(new Error('HTTP 500'), { userMessage: 'Le serveur ne répond pas.', fieldErrors: null })

const demande = (id) => ({
  id,
  nom_ecole: `École ${id}`,
  nom_demandeur: `Demandeur ${id}`,
  email_demandeur: `demandeur${id}@ecole.test`,
  usage_prevu: 'Licence informatique',
  slug_souhaite: `ecole-${id}`,
  statut: 'en_attente',
  created_at: new Date(2026, 11, 12, 15, 34).toISOString(),
})

beforeEach(() => {
  document.body.innerHTML = ''
  for (const f of [list, validate, refuse]) f.mockReset()
})

describe('#780 — le composable : la règle du motif, gardée AVANT tout appel', () => {
  function avecDemandes() {
    const api = useAdminSchoolRequests()
    api.demandes.value = [demande(1), demande(2)]
    api.total.value = 2
    return api
  }

  it('la règle est celle du serveur : 10 caractères au moins, 2 000 au plus (RefuseSchoolRequestRequest.php:30)', () => {
    expect(MOTIF_REFUS).toEqual({ min: 10, max: 2000 })
  })

  it.each([
    ['vide', ''],
    ['fait d’espaces', '          '],
    ['trop court', 'Court'],
    ['trop court une fois élagué comme au serveur', 'Court​​​​​'],
    ['trop long', 'x'.repeat(2001)],
  ])('un motif %s : aucun appel, la demande reste, et la règle est dite sous le champ', async (_cas, motif) => {
    const api = avecDemandes()

    expect(await api.refuser(1, motif)).toBe(false)
    expect(refuse).not.toHaveBeenCalled()
    expect(api.demandes.value.map((d) => d.id)).toEqual([1, 2])
    expect(api.erreursRefus.value.motif).not.toBe('')
    expect(api.erreursRefus.value.general).toBe('')
  })

  it('un motif de 10 caractères tout juste part au serveur, tel que saisi', async () => {
    refuse.mockResolvedValue({ success: true })
    const api = avecDemandes()

    expect(await api.refuser(1, ' 0123456789 ')).toBe(true)
    expect(refuse).toHaveBeenCalledWith(1, ' 0123456789 ')
  })

  it('un 422 sur le motif est rangé SOUS le champ, avec le message du serveur ; l’alerte reste vide', async () => {
    refuse.mockRejectedValue(rejet422({ motif_refus: [MESSAGE_DU_SERVEUR] }))
    const api = avecDemandes()

    expect(await api.refuser(1, MOTIF_VALIDE)).toBe(false)
    expect(api.erreursRefus.value).toEqual({ motif: MESSAGE_DU_SERVEUR, general: '' })
    expect(api.demandes.value).toHaveLength(2)
  })

  it('un 422 qui n’est d’aucun champ, ou une panne, va dans l’alerte de la fenêtre', async () => {
    refuse.mockRejectedValueOnce(rejet422({ statut: ['Demande déjà tranchée.'] }))
    const api = avecDemandes()
    await api.refuser(1, MOTIF_VALIDE)
    expect(api.erreursRefus.value).toEqual({ motif: '', general: 'Demande déjà tranchée.' })

    refuse.mockRejectedValueOnce(rejet500())
    await api.refuser(1, MOTIF_VALIDE)
    expect(api.erreursRefus.value).toEqual({ motif: '', general: 'Le serveur ne répond pas.' })
  })

  it('un succès retire la demande, le compte suit, et le refus est dit en nommant l’école', async () => {
    refuse.mockResolvedValue({ success: true })
    const api = avecDemandes()

    expect(await api.refuser(1, MOTIF_VALIDE)).toBe(true)
    expect(api.demandes.value.map((d) => d.id)).toEqual([2])
    expect(api.total.value).toBe(1)
    expect(api.messageRefus.value).toBe('Demande de « École 1 » refusée.')
    expect(api.erreursRefus.value).toEqual({ motif: '', general: '' })
  })

  it('le message de succès s’efface au geste suivant : actualiser, ou un autre refus', async () => {
    refuse.mockResolvedValue({ success: true })
    list.mockResolvedValue({ success: true, data: [demande(2)], meta: { current_page: 1, last_page: 1, total: 1 } })
    const api = avecDemandes()
    await api.refuser(1, MOTIF_VALIDE)
    await api.load()
    expect(api.messageRefus.value).toBe('')

    await api.refuser(2, MOTIF_VALIDE)
    expect(api.messageRefus.value).toBe('Demande de « École 2 » refusée.')
    await api.refuser(2, 'Court')
    expect(api.messageRefus.value).toBe('')
  })
})

async function monter() {
  list.mockResolvedValue({ success: true, data: [demande(1), demande(2)], meta: { current_page: 1, last_page: 1, total: 2 } })
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/demandes', component: AdminSchoolRequests }] })
  await router.push('/demandes')
  const w = mount({ template: '<router-view />' }, {
    attachTo: document.body,
    global: { plugins: [router], stubs: { DashboardLayout: { template: '<div><slot /></div>' }, ContentLoader: { template: '<div />' } } },
  })
  await flushPromises()
  return w
}

const carte = (w, id) => w.findAll('article.demande').find((a) => a.find('h2').text() === `École ${id}`)
const bouton = (racine, texte) => racine.findAll('button').find((b) => b.text() === texte)

async function ouvrirLeRefus(w, id = 1) {
  await bouton(carte(w, id), 'Refuser').trigger('click')
  await flushPromises()
  return w.find('[role="dialog"]')
}

describe('#780 — la fenêtre du refus : prévenir avant d’envoyer (R1)', () => {
  it('la règle est affichée sous le motif, et le champ ne laisse pas dépasser 2 000 caractères', async () => {
    const w = await monter()
    const fenetre = await ouvrirLeRefus(w)
    const champ = fenetre.find('textarea')
    const regle = fenetre.find(`#${champ.attributes('id')}-regle`)

    expect(regle.text()).toBe('10 caractères au moins (2 000 au plus).')
    expect(champ.attributes('aria-describedby').split(' ')).toContain(regle.attributes('id'))
    expect(champ.attributes('maxlength')).toBe('2000')
    w.unmount()
  })

  it('sous 10 caractères, « Refuser la demande » est inactif, dit pourquoi, et un clic n’envoie rien', async () => {
    const w = await monter()
    const fenetre = await ouvrirLeRefus(w)
    await fenetre.find('textarea').setValue('Court')
    const confirmer = bouton(fenetre, 'Refuser la demande')

    expect(confirmer.attributes('aria-disabled')).toBe('true')
    expect(w.find(`#${confirmer.attributes('aria-describedby')}`).text()).toBe('10 caractères au moins (2 000 au plus).')
    await confirmer.trigger('click')
    await flushPromises()
    expect(refuse).not.toHaveBeenCalled()
    expect(w.find('[role="dialog"]').exists()).toBe(true)
    w.unmount()
  })

  it('à 10 caractères (élagués comme au serveur), le bouton devient actif et ne renvoie plus à la règle', async () => {
    const w = await monter()
    const fenetre = await ouvrirLeRefus(w)
    await fenetre.find('textarea').setValue('  0123456789​ ')
    const confirmer = bouton(fenetre, 'Refuser la demande')

    expect(confirmer.attributes('aria-disabled')).toBe('false')
    expect(confirmer.attributes('aria-describedby')).toBeUndefined()
    w.unmount()
  })

  it.each([
    ['', '0 caractère'],
    ['a', '1 caractère'],
    ['  Dossier ​', '7 caractères'],
    ['Très bien 👍', '11 caractères'],
  ])('le compteur suit le motif tel que le serveur le comptera : « %s » → %s', async (motif, attendu) => {
    const w = await monter()
    const fenetre = await ouvrirLeRefus(w)
    await fenetre.find('textarea').setValue(motif)

    expect(fenetre.find('.champ__compteur').text()).toBe(attendu)
    w.unmount()
  })
})

describe('#780 — la fenêtre du refus : l’erreur du serveur SOUS le champ (R2)', () => {
  it('un 422 sur le motif s’affiche sous le champ, relié, et le focus y revient ; l’alerte de la fenêtre reste vide', async () => {
    refuse.mockRejectedValue(rejet422({ motif_refus: [MESSAGE_DU_SERVEUR] }))
    const w = await monter()
    const fenetre = await ouvrirLeRefus(w)
    const champ = fenetre.find('textarea')
    await champ.setValue(MOTIF_VALIDE)
    await bouton(fenetre, 'Refuser la demande').trigger('click')
    await flushPromises()
    const erreur = fenetre.find(`#${champ.attributes('id')}-erreur`)

    expect(erreur.text()).toBe(MESSAGE_DU_SERVEUR)
    expect(champ.attributes('aria-invalid')).toBe('true')
    expect(champ.attributes('aria-describedby').split(' ')).toContain(erreur.attributes('id'))
    expect(document.activeElement).toBe(champ.element)
    expect(fenetre.find('[role="alert"]').text()).toBe('')
    expect(champ.element.value).toBe(MOTIF_VALIDE)
    expect(carte(w, 1)).toBeDefined()
    w.unmount()
  })

  it('une panne se dit dans l’alerte de la fenêtre, pas sous le champ', async () => {
    refuse.mockRejectedValue(rejet500())
    const w = await monter()
    const fenetre = await ouvrirLeRefus(w)
    const champ = fenetre.find('textarea')
    await champ.setValue(MOTIF_VALIDE)
    await bouton(fenetre, 'Refuser la demande').trigger('click')
    await flushPromises()

    expect(fenetre.find('[role="alert"]').text()).toBe('Le serveur ne répond pas.')
    expect(fenetre.find(`#${champ.attributes('id')}-erreur`).text()).toBe('')
    expect(champ.attributes('aria-invalid')).toBe('false')
    w.unmount()
  })
})

describe('#780 — un refus réussi se dit près du titre (R3)', () => {
  it('la région de statut est là dès le montage, vide', async () => {
    const w = await monter()

    expect(w.find('.demandes-succes[role="status"]').exists()).toBe(true)
    expect(w.find('.demandes-succes').text()).toBe('')
    w.unmount()
  })

  it('le refus réussi retire la carte, ferme la fenêtre, et le dit en nommant l’école, près du titre où va le focus', async () => {
    refuse.mockResolvedValue({ success: true })
    const w = await monter()
    const fenetre = await ouvrirLeRefus(w)
    await fenetre.find('textarea').setValue(MOTIF_VALIDE)
    await bouton(fenetre, 'Refuser la demande').trigger('click')
    await flushPromises()

    expect(carte(w, 1)).toBeUndefined()
    expect(w.find('[role="dialog"]').exists()).toBe(false)
    expect(w.find('.demandes-succes[role="status"]').text()).toBe('Demande de « École 1 » refusée.')
    expect(document.activeElement).toBe(w.find('h1').element)
    w.unmount()
  })
})

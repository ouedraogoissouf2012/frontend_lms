/**
 * #779 — la page « Demandes d'ouverture », refaite (remarque n° 2 du test de bout en bout du 12/12 : « un ramassis
 * côté UX/UI »).
 *
 * Ce que ces tests tiennent, chacun contre un défaut relevé sur origin/dev (AdminSchoolRequests.vue) :
 * - des données BRUTES : `nom — courriel` collés, téléphone et formations sans libellé (:51-53) ;
 * - la date technique `2026-12-12T15:34:07.000000Z` affichée telle quelle (:54) ;
 * - le jargon « souhait : » et « Slug à l'ouverture » (:54, :56) ;
 * - « Valider » et « Refuser » au même style, le motif toujours ouvert, un refus sans confirmation (:61-80) ;
 * - aucun statut, aucune vue d'ensemble.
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
import { formatDateHeure } from '@/utils/formatters'

// Des dates LOCALES : le rendu attendu ne dépend pas du fuseau de la machine de test.
const RECUE_1 = new Date(2026, 11, 12, 15, 34, 7).toISOString()
const RECUE_2 = new Date(2026, 11, 13, 9, 5, 0).toISOString()
const demande = (id, champs = {}) => ({
  id,
  nom_ecole: `École ${id}`,
  nom_demandeur: `Demandeur ${id}`,
  email_demandeur: `demandeur${id}@ecole.test`,
  telephone_demandeur: '+225 07 00 00 00',
  usage_prevu: 'Licence informatique, BTS gestion',
  slug_souhaite: `ecole-${id}`,
  statut: 'en_attente',
  created_at: RECUE_1,
  ...champs,
})

async function monter({ demandes = [demande(1), demande(2, { created_at: RECUE_2, telephone_demandeur: null })], meta } = {}) {
  list.mockResolvedValue({ success: true, data: demandes, meta: meta ?? { current_page: 1, last_page: 1, total: demandes.length } })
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
/** Les paires libellé → valeur d'une carte, lues dans sa liste de définitions. */
const details = (c) => Object.fromEntries(c.findAll('dt').map((dt) => [dt.text(), dt.element.nextElementSibling.textContent.trim()]))

beforeEach(() => {
  document.body.innerHTML = ''
  for (const f of [list, validate, refuse]) f.mockReset()
})

describe('#779 — une demande se lit d’un coup d’œil', () => {
  it('chaque information porte son libellé : plus de « nom — courriel » collés', async () => {
    const w = await monter()

    // #865 E01 : le type d'établissement, « Non renseigné » pour une demande déposée sans lui (le serveur l'accepte
    // depuis lms_backend#1981 ; la fixture n'en porte pas).
    expect(details(carte(w, 1))).toEqual({
      "Type d'établissement": 'Non renseigné',
      Demandeur: 'Demandeur 1',
      Courriel: 'demandeur1@ecole.test',
      Téléphone: '+225 07 00 00 00',
      'Formations prévues': 'Licence informatique, BTS gestion',
    })
    expect(details(carte(w, 2)).Téléphone).toBe('Non renseigné')
    w.unmount()
  })

  it('la date est lisible, en heure locale, jamais la date technique du serveur', async () => {
    const w = await monter()
    const c = carte(w, 1)

    expect(c.find('.demande__recue').text()).toBe('Reçue le 12 décembre 2026 à 15 h 34')
    expect(c.find('time').attributes('datetime')).toBe(RECUE_1)
    expect(w.text()).not.toContain(RECUE_1)
    w.unmount()
  })

  it('le statut est un badge en clair', async () => {
    const w = await monter()

    expect(carte(w, 1).find('.demande__statut').text()).toBe('En attente')
    w.unmount()
  })

  it('un statut inconnu n’affiche aucun badge, jamais la valeur brute', async () => {
    const w = await monter({ demandes: [demande(1, { statut: 'archivee' })] })

    expect(carte(w, 1).find('.demande__statut').exists()).toBe(false)
    expect(w.text()).not.toContain('archivee')
    w.unmount()
  })

  it('plus de jargon : « Identifiant de l’école », expliqué, à la place de « slug » et « souhait »', async () => {
    const w = await monter()
    const c = carte(w, 1)
    const champ = c.find('input')

    expect(w.text()).not.toMatch(/slug|souhait/i)
    expect(c.find(`label[for="${champ.attributes('id')}"]`).text()).toBe("Identifiant de l'école")
    expect(champ.element.value).toBe('ecole-1')
    // #781 (R1) : le champ est décrit par son aide, puis sa règle et son erreur ; l'aide vient en premier.
    const [aide] = champ.attributes('aria-describedby').split(' ')
    expect(c.find(`#${aide}`).text()).toContain('tiré du nom de l’école')
    w.unmount()
  })

  it('l’identifiant modifié est celui envoyé à la validation', async () => {
    validate.mockResolvedValue({ success: true, data: { activation_url: 'https://lms.test/activation/x' } })
    const w = await monter()
    await carte(w, 1).find('input').setValue('ecole-renommee')
    await bouton(carte(w, 1), 'Valider').trigger('click')
    await flushPromises()

    expect(validate).toHaveBeenCalledWith(1, 'ecole-renommee')
    w.unmount()
  })
})

describe('#779 — une vue d’ensemble', () => {
  it('dit combien de demandes attendent, et depuis quand (le serveur les sert de la plus ancienne à la plus récente)', async () => {
    const w = await monter({ meta: { current_page: 1, last_page: 2, total: 27 } })

    expect(w.find('.demandes-synthese').text()).toBe('27 demandes en attente · la plus ancienne reçue le 12 décembre 2026')
    w.unmount()
  })

  it('sur une autre page que la première, ne prétend pas connaître la plus ancienne', async () => {
    const w = await monter({ meta: { current_page: 2, last_page: 2, total: 27 } })

    expect(w.find('.demandes-synthese').text()).toBe('27 demandes en attente')
    w.unmount()
  })

  it('sans total du serveur et sur plusieurs pages, n’affiche aucun nombre deviné', async () => {
    const w = await monter({ meta: { current_page: 1, last_page: 3 } })

    expect(w.find('.demandes-synthese').text()).toBe('')
    w.unmount()
  })
})

describe('#779 — des actions hiérarchisées, un refus confirmé', () => {
  it('« Valider » est l’action principale, « Refuser » l’action dangereuse', async () => {
    const w = await monter()
    const c = carte(w, 1)

    expect(bouton(c, 'Valider').classes()).toContain('base-btn--primary')
    expect(bouton(c, 'Refuser').classes()).toContain('base-btn--danger')
    w.unmount()
  })

  it('aucun champ de motif tant qu’on ne refuse pas', async () => {
    const w = await monter()

    expect(w.find('textarea').exists()).toBe(false)
    w.unmount()
  })

  it('« Refuser » ouvre une fenêtre qui nomme l’école, en pleine largeur, avec le motif dans une FormGrid ; rien n’est envoyé', async () => {
    const w = await monter()
    await bouton(carte(w, 1), 'Refuser').trigger('click')
    await flushPromises()
    const fenetre = w.find('[role="dialog"]')

    expect(fenetre.find('.modal-title').text()).toBe('Refuser la demande de « École 1 »')
    expect(fenetre.classes()).toContain('modal-formulaire')
    expect(fenetre.find('.form-grid textarea').exists()).toBe(true)
    expect(document.activeElement).toBe(fenetre.find('textarea').element)
    expect(refuse).not.toHaveBeenCalled()
    w.unmount()
  })

  it('« Annuler » ferme la fenêtre sans rien envoyer, et rend le focus au « Refuser » de la carte', async () => {
    const w = await monter()
    const declencheur = bouton(carte(w, 1), 'Refuser')
    declencheur.element.focus()
    await declencheur.trigger('click')
    await flushPromises()
    await bouton(w.find('[role="dialog"]'), 'Annuler').trigger('click')
    await flushPromises()

    expect(w.find('[role="dialog"]').exists()).toBe(false)
    expect(refuse).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(declencheur.element)
    w.unmount()
  })

  it('un refus confirmé envoie le motif, retire la carte, ferme la fenêtre, et le compte suit', async () => {
    refuse.mockResolvedValue({ success: true })
    const w = await monter()
    await bouton(carte(w, 1), 'Refuser').trigger('click')
    await flushPromises()
    await w.find('textarea').setValue('Dossier incomplet pour ouvrir.')
    await bouton(w, 'Refuser la demande').trigger('click')
    await flushPromises()

    expect(refuse).toHaveBeenCalledWith(1, 'Dossier incomplet pour ouvrir.')
    expect(carte(w, 1)).toBeUndefined()
    expect(w.find('[role="dialog"]').exists()).toBe(false)
    expect(w.find('.demandes-synthese').text()).toBe('1 demande en attente · la plus ancienne reçue le 13 décembre 2026')
    w.unmount()
  })

  // #780 : un motif trop court ne part plus (R1) ; le refus raté est ici une panne du serveur, motif valide.
  it('un refus raté se dit DANS la fenêtre, qui reste ouverte et garde le motif (le bandeau de la page serait caché)', async () => {
    refuse.mockRejectedValue(Object.assign(new Error('HTTP 500'), { userMessage: 'Le serveur ne répond pas.' }))
    const w = await monter()
    await bouton(carte(w, 1), 'Refuser').trigger('click')
    await flushPromises()
    await w.find('textarea').setValue('Dossier incomplet pour ouvrir.')
    await bouton(w, 'Refuser la demande').trigger('click')
    await flushPromises()
    const fenetre = w.find('[role="dialog"]')

    expect(fenetre.find('[role="alert"]').text()).toBe('Le serveur ne répond pas.')
    expect(fenetre.find('textarea').element.value).toBe('Dossier incomplet pour ouvrir.')
    expect(carte(w, 1)).toBeDefined()
    expect(w.find('.annonce[role="alert"]').text()).toBe('')
    w.unmount()
  })

  it('rouverte pour une AUTRE demande, la fenêtre repart d’un motif vide et sans erreur', async () => {
    refuse.mockRejectedValue(Object.assign(new Error('HTTP 500'), { userMessage: 'Le serveur ne répond pas.' }))
    const w = await monter()
    await bouton(carte(w, 1), 'Refuser').trigger('click')
    await flushPromises()
    await w.find('textarea').setValue('Dossier incomplet pour ouvrir.')
    await bouton(w, 'Refuser la demande').trigger('click')
    await flushPromises()
    await bouton(w.find('[role="dialog"]'), 'Annuler').trigger('click')
    await bouton(carte(w, 2), 'Refuser').trigger('click')
    await flushPromises()
    const fenetre = w.find('[role="dialog"]')

    expect(fenetre.find('.modal-title').text()).toBe('Refuser la demande de « École 2 »')
    expect(fenetre.find('textarea').element.value).toBe('')
    expect(fenetre.find('[role="alert"]').text()).toBe('')
    w.unmount()
  })
})

describe('#779 — formatDateHeure', () => {
  it('écrit la date et l’heure en clair, en heure locale', () => {
    expect(formatDateHeure(new Date(2026, 11, 12, 15, 34))).toBe('12 décembre 2026 à 15 h 34')
    expect(formatDateHeure(new Date(2026, 0, 3, 9, 5))).toBe('3 janvier 2026 à 9 h 05')
  })

  it('lit la date telle que le serveur l’envoie (microsecondes, UTC)', () => {
    const serveur = '2026-12-12T15:34:07.000000Z'

    expect(formatDateHeure(serveur)).toBe(formatDateHeure(new Date(Date.UTC(2026, 11, 12, 15, 34, 7))))
    expect(formatDateHeure(serveur)).not.toBe('—')
  })

  it('une date absente ou invalide donne le repli, jamais « Invalid Date »', () => {
    expect(formatDateHeure(null)).toBe('—')
    expect(formatDateHeure('n’importe quoi', { fallback: '' })).toBe('')
  })
})

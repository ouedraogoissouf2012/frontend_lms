/**
 * front#814 (lms_backend#1888) — les quatre écrans qui démarrent une visio lisent la MÊME règle (`repriseDeVisio`) :
 * une visio terminée dont les présences ne sont pas arrêtées se REPREND ; arrêtées, l'écran dit quoi faire ; le refus
 * du serveur (409 `visio_consignee`) se lit SOUS le bouton qui l'a déclenché, pas dans un bandeau ni un toast (R2).
 */
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { defineComponent } from 'vue'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import VisioManager from '@/components/visio/VisioManager.vue'
import SeanceCardActions from '@/components/seances/SeanceCardActions.vue'
import SeanceDetailsVisio from '@/components/seances/SeanceDetailsVisio.vue'
import DemarrerLaVisio from '@/components/visio/DemarrerLaVisio.vue'
import { useEventDetail } from '@/composables/useEventDetail'
import { auth } from '@/services/api'
import lmsService from '@/services/lms'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { messageForReason } from '@/services/errorHandler'
import { PRESENCES_ARRETEES } from '@/utils/repriseDeVisio'
import { VISIO_SEANCE_PASSEE } from '@/utils/visioTimeWindow'

const HEURE = 60 * 60 * 1000
const maintenant = Date.now()
// Une séance en cours (fenêtre ouverte), heures ISO de l'école LMS.
const EN_COURS = { heure_debut: new Date(maintenant - HEURE).toISOString(), heure_fin: new Date(maintenant + HEURE).toISOString() }
const CONSIGNEE = 'Les présences de cette séance sont déjà arrêtées. Créez une nouvelle séance pour reprendre le cours.'
const refusConsignee = () => ({ response: { status: 409, data: { success: false, message: 'texte serveur', reason: 'visio_consignee' } } })

describe('le motif visio_consignee : le texte du catalogue, qui dit quoi faire', () => {
  it('reason → catégorie visioConsignee, jamais le texte du serveur', () => {
    expect(messageForReason('visio_consignee')).toBe(CONSIGNEE)
    expect(ERROR_MESSAGES.visioConsignee).toBe(CONSIGNEE)
  })
})

describe('DemarrerLaVisio — le bouton partagé', () => {
  const monter = (seance, props = {}) => mount(DemarrerLaVisio, { props: { seance, ...props } })
  const terminee = (arretees) => ({ visio: { enabled: true, status: 'terminee', presences_arretees: arretees }, programmation: EN_COURS })

  it('terminée, non arrêtée : « Reprendre la visio », qui émet demarrer', async () => {
    const w = monter(terminee(false))
    expect(w.find('button').text()).toBe('Reprendre la visio')
    await w.find('button').trigger('click')
    expect(w.emitted('demarrer')).toHaveLength(1)
  })

  it('arrêtée : aucun bouton, la mention dit quoi faire', () => {
    const w = monter(terminee(true))
    expect(w.find('button').exists()).toBe(false)
    expect(w.text()).toBe(PRESENCES_ARRETEES)
  })

  it('le refus se lit sous le bouton, en alerte', () => {
    const w = monter(terminee(false), { erreur: CONSIGNEE })
    expect(w.find('[role="alert"]').text()).toBe(CONSIGNEE)
  })

  it('taireLaSeancePassee : rien sous une séance passée, sauf un refus', () => {
    const passee = { visio: { enabled: true, status: 'terminee' }, programmation: { heure_fin: '2020-01-01T10:00:00Z' } }
    expect(monter(passee, { taireLaSeancePassee: true }).html()).not.toContain('demarrer-la-visio')
    expect(monter(passee).text()).toBe(VISIO_SEANCE_PASSEE)
    expect(monter(passee, { taireLaSeancePassee: true, erreur: CONSIGNEE }).text()).toContain(CONSIGNEE)
  })
})

describe('SeanceCardActions — « Mes séances »', () => {
  const carte = (visio, props = {}) => mount(SeanceCardActions, {
    props: { seance: { id: 9, visio: { enabled: true, room_id: 'salle', ...visio }, programmation: EN_COURS }, isEnseignant: true, ...props },
  })

  it('terminée, non arrêtée : « Reprendre la visio » ; le clic émet start avec la séance', async () => {
    const w = carte({ status: 'terminee', presences_arretees: false })
    const bouton = w.findAll('button').find((b) => b.text() === 'Reprendre la visio')
    await bouton.trigger('click')
    expect(w.emitted('start')[0][0].id).toBe(9)
  })

  it('arrêtée : pas de reprise, la mention', () => {
    const texte = carte({ status: 'terminee', presences_arretees: true }).text()
    expect(texte).not.toContain('Reprendre la visio')
    expect(texte).toContain(PRESENCES_ARRETEES)
  })

  it('le refus de CETTE séance sous son bouton', () => {
    const w = carte({ status: 'terminee', presences_arretees: false }, { erreurDeDemarrage: CONSIGNEE })
    expect(w.find('[role="alert"]').text()).toBe(CONSIGNEE)
  })
})

describe('useEventDetail — le calendrier', () => {
  const capacite = (visio) => {
    let api
    const data = { id: 3, visio: { enabled: true, ...visio }, programmation: EN_COURS }
    mount(defineComponent({ setup() { api = useEventDetail({ event: { extendedProps: { eventType: 'seance', data } }, userRole: 'teacher' }, () => {}); return () => null } }))
    return api
  }

  it('terminée, non arrêtée : démarrer (reprendre) reste proposé', () => {
    const api = capacite({ status: 'terminee', presences_arretees: false })
    expect(api.canStartVisio.value).toBe(true)
    expect(api.motifVisioFermee.value).toBeNull()
  })

  it('arrêtée : pas de démarrage, la mention est le motif', () => {
    const api = capacite({ status: 'terminee', presences_arretees: true })
    expect(api.canStartVisio.value).toBe(false)
    expect(api.motifVisioFermee.value).toBe(PRESENCES_ARRETEES)
  })
})

describe('SeanceDetailsVisio — le détail (window.can_start du serveur fait foi)', () => {
  const detail = (visio, props = {}) => mount(SeanceDetailsVisio, {
    props: { visio: { enabled: true, ...visio }, seance: { id: 4 }, isTeacher: true, ...props },
  })
  const fenetre = (canStart) => ({ has_started: true, is_in_window: canStart, can_start: canStart })

  it('terminée, can_start : « Reprendre la visio »', () => {
    expect(detail({ status: 'terminee', presences_arretees: false, window: fenetre(true) }).text()).toContain('Reprendre la visio')
  })

  it('arrêtée (can_start faux côté serveur) : la mention, pas « fenêtre fermée »', () => {
    const texte = detail({ status: 'terminee', presences_arretees: true, window: fenetre(false) }).text()
    expect(texte).toContain(PRESENCES_ARRETEES)
    expect(texte).not.toContain('Reprendre la visio')
  })

  it('le refus sous le bouton', () => {
    const w = detail({ status: 'terminee', presences_arretees: false, window: fenetre(true) }, { erreurDeDemarrage: CONSIGNEE })
    expect(w.find('[role="alert"]').text()).toBe(CONSIGNEE)
  })
})

describe('VisioManager — classes et matières (forme plate)', () => {
  let getUserSpy
  beforeEach(() => { getUserSpy = vi.spyOn(auth, 'getUser').mockReturnValue({ role: 'enseignant' }) })
  afterEach(() => { getUserSpy.mockRestore(); vi.restoreAllMocks() })
  const monter = (visio) => mount(VisioManager, {
    props: { seance: { id: 12, visio_enabled: true, visio_active: false, programmation: EN_COURS, ...visio } },
    global: { plugins: [createPinia()], stubs: { ParticipantsModal: true } },
  })

  it('terminée, non arrêtée : « Reprendre la visio »', () => {
    expect(monter({ visio_status: 'terminee', visio_presences_arretees: false }).text()).toContain('Reprendre la visio')
  })

  it('arrêtée : la mention, aucun bouton de démarrage', () => {
    const texte = monter({ visio_status: 'terminee', visio_presences_arretees: true }).text()
    expect(texte).toContain(PRESENCES_ARRETEES)
    expect(texte).not.toContain('Reprendre la visio')
  })

  it('409 visio_consignee : le motif sous le bouton, pas de toast', async () => {
    vi.spyOn(lmsService, 'startVisio').mockRejectedValue(refusConsignee())
    const w = monter({ visio_status: 'terminee', visio_presences_arretees: false })
    await w.findAll('button').find((b) => b.text() === 'Reprendre la visio').trigger('click')
    await flushPromises()
    expect(w.find('[role="alert"]').text()).toBe(CONSIGNEE)
  })
})

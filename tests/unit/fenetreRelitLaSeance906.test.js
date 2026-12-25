/**
 * #906 — au calendrier, un démarrage RÉUSSI suivi d'une entrée coupée laissait la fenêtre de l'événement sur l'état
 * chargé à son ouverture (« Programmée », « Démarrer la visio »). La fenêtre relit désormais la séance :
 *
 * 1. `TeacherSchedule` relit le calendrier après chaque démarrage tenté, comme « Mes séances » (`useTeacherSeances`) :
 *    un démarrage réussi suivi d'une entrée refusée doit montrer la séance en direct ;
 * 2. la fenêtre ouverte relit SON événement dans la liste rechargée (même identifiant) : « Rejoindre la visio » y est
 *    alors proposé pour réessayer. Un événement absent de la liste rechargée reste tel quel ; une fenêtre fermée le reste.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, h as rendu, nextTick, provide, reactive, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const h = vi.hoisted(() => ({ demarrerEtEntrer: vi.fn(), joinTrackedVisio: vi.fn(), relire: vi.fn() }))
vi.mock('@/composables/useDemarrerEtEntrer', () => ({ useDemarrerEtEntrer: () => ({ demarrerEtEntrer: h.demarrerEtEntrer }) }))
vi.mock('@/composables/useTrackedVisioJoin', () => ({ useTrackedVisioJoin: () => ({ joinTrackedVisio: h.joinTrackedVisio }) }))
vi.mock('@/composables/useScheduleConnexion', async () => {
  const { computed } = await import('vue')
  return { useScheduleConnexion: () => ({ currentUser: computed(() => ({ name: 'Enseignant 1' })), connecte: computed(() => true) }) }
})
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/services/visioFeedback', () => ({
  notifyVisioError: vi.fn(), notifyVisioWarning: vi.fn(), notifyVisioSuccess: vi.fn(), confirmVisioAction: vi.fn(),
}))

import TeacherSchedule from '@/views/teacher/TeacherSchedule.vue'
import { CLE_ENTREE_EN_VISIO } from '@/composables/useEntreeEnVisio'
import { useFenetreDEvenement } from '@/composables/useFenetreDEvenement'

const refus = (statut, userMessage) => Object.assign(new Error(`HTTP ${statut}`), { response: { status: statut, data: {} }, userMessage })
const PROGRAMMEE = Object.freeze({ id: 'seance-9', title: 'Maths', extendedProps: { eventType: 'seance', visio: { status: 'programmee' } } })
const EN_DIRECT = Object.freeze({ id: 'seance-9', title: 'Maths', extendedProps: { eventType: 'seance', visio: { status: 'active' } } })
const AUTRE = Object.freeze({ id: 'seance-10', title: 'Français', extendedProps: { eventType: 'seance' } })

beforeEach(() => {
  h.demarrerEtEntrer.mockReset()
  h.joinTrackedVisio.mockReset()
  h.relire.mockReset().mockResolvedValue(undefined)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

describe('#906 — la fenêtre relit son événement à chaque rechargement du calendrier', () => {
  function monterLaFenetre(ouvert) {
    const selectedEvent = ref(ouvert)
    const events = ref([PROGRAMMEE, AUTRE])
    const Fenetre = defineComponent({ setup() { useFenetreDEvenement(selectedEvent, events); return () => null } })
    const Hote = defineComponent({
      setup() { provide(CLE_ENTREE_EN_VISIO, reactive({ seanceId: null, attente: null, erreur: null })); return () => rendu(Fenetre) },
    })
    mount(Hote)
    return { selectedEvent, events }
  }

  it('ouverte sur la séance programmée, le calendrier rechargé la dit en direct : la fenêtre montre l’état relu', async () => {
    const { selectedEvent, events } = monterLaFenetre(PROGRAMMEE)
    events.value = [AUTRE, EN_DIRECT]
    await nextTick()
    expect(selectedEvent.value).toBe(EN_DIRECT)
  })

  it('absent de la liste rechargée (filtre, séance retirée) : l’événement ouvert reste tel quel', async () => {
    const { selectedEvent, events } = monterLaFenetre(PROGRAMMEE)
    events.value = [AUTRE]
    await nextTick()
    expect(selectedEvent.value).toBe(PROGRAMMEE)
    events.value = []
    await nextTick()
    expect(selectedEvent.value).toBe(PROGRAMMEE)
  })

  it('fermée : un rechargement ne la rouvre pas', async () => {
    const { selectedEvent, events } = monterLaFenetre(null)
    events.value = [EN_DIRECT]
    await nextTick()
    expect(selectedEvent.value).toBeNull()
  })
})

describe('#906 — TeacherSchedule relit le calendrier après chaque démarrage tenté', () => {
  function monterLeCalendrier() {
    const w = mount(TeacherSchedule, {
      global: {
        stubs: {
          DashboardLayout: { template: '<div><slot /></div>' },
          UniversalCalendar: defineComponent({
            name: 'UniversalCalendar',
            emits: ['event-action'],
            setup(_, { expose }) { expose({ refreshEvents: h.relire }); return () => rendu('div') },
          }),
        },
      },
    })
    const agir = async (action) => {
      w.findComponent({ name: 'UniversalCalendar' }).vm.$emit('event-action', action)
      await flushPromises()
    }
    return { agir }
  }

  it('démarrage réussi, entrée coupée : le calendrier est relu (la séance est désormais en direct)', async () => {
    h.demarrerEtEntrer.mockRejectedValue(refus(0, 'Connexion à la visio impossible. Vérifiez votre réseau.'))
    const { agir } = monterLeCalendrier()
    await agir({ type: 'startVisio', data: { id: 9 } })
    expect(h.demarrerEtEntrer).toHaveBeenCalledWith(9)
    expect(h.relire).toHaveBeenCalledTimes(1)
  })

  it('démarrage et entrée réussis : le calendrier est relu, comme avant', async () => {
    h.demarrerEtEntrer.mockResolvedValue({ success: true, data: { id: 9 } })
    const { agir } = monterLeCalendrier()
    await agir({ type: 'startVisio', data: { id: 9 } })
    expect(h.relire).toHaveBeenCalledTimes(1)
  })

  it('démarrage refusé : le calendrier est relu aussi, il dit l’état réel de la séance', async () => {
    h.demarrerEtEntrer.mockRejectedValue(refus(409, 'Les présences de cette séance sont déjà arrêtées.'))
    const { agir } = monterLeCalendrier()
    await agir({ type: 'startVisio', data: { id: 9 } })
    expect(h.relire).toHaveBeenCalledTimes(1)
  })
})

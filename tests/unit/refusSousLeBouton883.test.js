/**
 * #883 — les refus d'entrée en visio se lisent SOUS le bouton, jamais dans un toast hors de vue, et la suite
 * « démarrer puis entrer » n'est écrite qu'une fois (`useDemarrerEtEntrer`, #857).
 *
 * - `useEntreeEnVisio` : l'état d'une entrée (quelle séance, quelle attente, quel refus) pour les calendriers, que le
 *   pied d'événement (`EventDetailActions`) lit par injection, sous son propre bouton ;
 * - `VisioManager` (pages des classes et des matières) : « Rejoindre la visio » dit son attente et son refus sous le
 *   bouton ;
 * - les libellés d'attente sont ceux de #857 : « Démarrage de la visio… », « Ouverture de la visio… ».
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createPinia } from 'pinia'

const h = vi.hoisted(() => ({ demarrerEtEntrer: vi.fn(), joinTrackedVisio: vi.fn(), erreurToast: vi.fn(), attentionToast: vi.fn() }))
vi.mock('@/composables/useDemarrerEtEntrer', () => ({ useDemarrerEtEntrer: () => ({ demarrerEtEntrer: h.demarrerEtEntrer }) }))
vi.mock('@/composables/useTrackedVisioJoin', () => ({ useTrackedVisioJoin: () => ({ joinTrackedVisio: h.joinTrackedVisio }) }))
vi.mock('@/services/visioFeedback', () => ({
  notifyVisioError: h.erreurToast, notifyVisioWarning: h.attentionToast, notifyVisioSuccess: vi.fn(), confirmVisioAction: vi.fn(),
}))

import { ATTENTE_DEMARRAGE, ATTENTE_OUVERTURE, CLE_ENTREE_EN_VISIO, useEntreeEnVisio } from '@/composables/useEntreeEnVisio'
import EventDetailActions from '@/components/calendar/EventDetailActions.vue'
import VisioManager from '@/components/visio/VisioManager.vue'
import { auth } from '@/services/api'

const refus = (statut, userMessage) => Object.assign(new Error(`HTTP ${statut}`), { response: { status: statut, data: {} }, userMessage })

beforeEach(() => {
  h.demarrerEtEntrer.mockReset().mockResolvedValue(undefined)
  h.joinTrackedVisio.mockReset().mockResolvedValue({ success: true })
  h.erreurToast.mockReset()
  h.attentionToast.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('#883 — la suite « démarrer puis entrer » n’est écrite qu’une fois', () => {
  it('seul useDemarrerEtEntrer appelle startVisio du service', () => {
    const fichiers = []
    const parcourir = (dossier) => {
      for (const nom of readdirSync(dossier)) {
        const chemin = join(dossier, nom)
        if (statSync(chemin).isDirectory()) {
          if (nom !== '__tests__' && nom !== 'services') parcourir(chemin)
        } else if (/\.(js|vue)$/.test(nom) && /\.startVisio\(/.test(readFileSync(chemin, 'utf8'))) {
          fichiers.push(chemin.replace(/\\/g, '/'))
        }
      }
    }
    parcourir('src')
    expect(fichiers).toEqual(['src/composables/useDemarrerEtEntrer.js'])
  })
})

describe('#883 — useEntreeEnVisio : une attente, puis un refus lu sous le bouton', () => {
  it('démarrer : la fonction commune, l’attente de #857, aucun toast', async () => {
    let tenir
    h.demarrerEtEntrer.mockImplementation(() => new Promise((r) => { tenir = r }))
    const entree = useEntreeEnVisio({ nomParDefaut: 'Enseignant' })

    const enVol = entree.demarrer({ id: 9 })
    expect(entree.etat).toMatchObject({ seanceId: 9, attente: ATTENTE_DEMARRAGE, erreur: null })
    tenir()
    expect(await enVol).toBe(true)

    expect(h.demarrerEtEntrer).toHaveBeenCalledWith(9)
    expect(entree.etat).toMatchObject({ seanceId: 9, attente: null, erreur: null })
    expect(h.erreurToast).not.toHaveBeenCalled()
  })

  it('démarrer refusé : le motif dans l’état, jamais dans un toast', async () => {
    h.demarrerEtEntrer.mockRejectedValue(refus(409, 'Les présences de cette séance sont déjà arrêtées.'))
    const entree = useEntreeEnVisio({ nomParDefaut: 'Enseignant' })

    expect(await entree.demarrer({ id: 9 })).toBe(false)

    expect(entree.etat).toMatchObject({ seanceId: 9, attente: null, erreur: 'Les présences de cette séance sont déjà arrêtées.' })
    expect(h.erreurToast).not.toHaveBeenCalled()
  })

  it('entrer : l’attente de #857, puis un 400 dit « pas encore active »', async () => {
    h.joinTrackedVisio.mockRejectedValue(refus(400))
    const entree = useEntreeEnVisio({ nomParDefaut: 'Etudiant' })

    const enVol = entree.entrer({ id: 7 })
    expect(entree.etat.attente).toBe(ATTENTE_OUVERTURE)
    expect(await enVol).toBe(false)

    expect(entree.etat.erreur).toBe("La visio n'est pas encore active. Attendez que l'enseignant la démarre.")
    expect(h.attentionToast).not.toHaveBeenCalled()
  })

  it('entrer refusé avec un motif : le message du catalogue', async () => {
    h.joinTrackedVisio.mockRejectedValue(refus(403, 'Message du catalogue pour ce motif.'))
    const entree = useEntreeEnVisio({ nomParDefaut: 'Etudiant' })

    await entree.entrer({ id: 7 })

    expect(entree.etat.erreur).toBe('Message du catalogue pour ce motif.')
    expect(h.erreurToast).not.toHaveBeenCalled()
  })

  it('une seconde demande pendant le vol est ignorée', async () => {
    h.joinTrackedVisio.mockImplementation(() => new Promise(() => {}))
    const entree = useEntreeEnVisio({ nomParDefaut: 'Etudiant' })

    void entree.entrer({ id: 7 })
    await entree.entrer({ id: 7 })

    expect(h.joinTrackedVisio).toHaveBeenCalledTimes(1)
  })
})

describe('#883 — le pied d’événement du calendrier lit l’attente et le refus sous SON bouton', () => {
  const pied = (props, etat) => mount(EventDetailActions, {
    props: { isSeance: true, ...props },
    global: { provide: { [CLE_ENTREE_EN_VISIO]: etat } },
  })

  it('enseignant : « Démarrage de la visio… », puis le refus sous le bouton de démarrage', () => {
    const enVol = pied({ userRole: 'teacher', canStartVisio: true, eventData: { id: 9 } }, { seanceId: 9, attente: ATTENTE_DEMARRAGE, erreur: null })
    const bouton = enVol.findAll('button').find((b) => b.text() === ATTENTE_DEMARRAGE)
    expect(bouton.attributes('disabled')).toBeDefined()

    const refuse = pied({ userRole: 'teacher', canStartVisio: true, eventData: { id: 9 } }, { seanceId: 9, attente: null, erreur: 'Visio fermée.' })
    expect(refuse.get('[role="alert"]').text()).toBe('Visio fermée.')
  })

  it('apprenant : « Ouverture de la visio… », puis le refus sous « Rejoindre la visio »', () => {
    const props = { userRole: 'student', canJoinVisio: true, eventData: { id: 7 } }
    const enVol = pied(props, { seanceId: 7, attente: ATTENTE_OUVERTURE, erreur: null })
    expect(enVol.findAll('button').some((b) => b.text() === ATTENTE_OUVERTURE)).toBe(true)

    expect(pied(props, { seanceId: 7, attente: null, erreur: 'Refus.' }).get('[role="alert"]').text()).toBe('Refus.')
  })

  it('le refus d’une AUTRE séance ne s’affiche pas ici', () => {
    const w = pied({ userRole: 'student', canJoinVisio: true, eventData: { id: 7 } }, { seanceId: 8, attente: null, erreur: 'Refus.' })
    expect(w.find('[role="alert"]').exists()).toBe(false)
  })
})

describe('#883 — VisioManager : « Rejoindre la visio » dit son refus sous le bouton', () => {
  it('le refus de l’entrée sous le bouton, aucun toast', async () => {
    vi.spyOn(auth, 'getUser').mockReturnValue({ role: 'etudiant', name: 'Awa' })
    h.joinTrackedVisio.mockRejectedValue(refus(403, 'Message du catalogue pour ce motif.'))
    const w = mount(VisioManager, {
      props: { seance: { id: 1, visio_enabled: true, visio_active: true, visio_room_id: 'lms_abc' } },
      global: { plugins: [createPinia()], stubs: { ParticipantsModal: true } },
    })

    await w.findAll('button').find((b) => b.text().includes('Rejoindre la visio')).trigger('click')
    await flushPromises()

    expect(w.get('[role="alert"]').text()).toBe('Message du catalogue pour ce motif.')
    expect(h.erreurToast).not.toHaveBeenCalled()
  })
})

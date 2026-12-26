/**
 * front#914, lms_backend#1936 (R2) : les rappels de séance des Paramètres sont lus et écrits sur le SERVEUR.
 * - rien n'est inventé avant la réponse (interrupteur désactivé) ; une lecture en échec le dit ;
 * - un choix n'est annoncé qu'après la réponse du serveur, avec la valeur relue ; en échec, retour à l'état d'avant ;
 * - plus aucun `localStorage` pour les rappels.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), success: vi.fn(), error: vi.fn() }))

vi.mock('@/services/api', () => ({ default: { get: (...a) => h.get(...a), put: (...a) => h.put(...a) } }))
vi.mock('@/composables/useToast', () => ({ toast: { success: (...a) => h.success(...a), error: (...a) => h.error(...a) } }))

import { TEXTES_RAPPELS, useRappelsDeSeance } from '@/composables/useRappelsDeSeance'
import StudentNotifications from '@/components/student/SettingsNotifications.vue'
import TeacherNotifications from '@/components/teacher/SettingsNotifications.vue'

const CHEMIN = '/lms/notifications/mes-preferences'
const repondre = (valeur) => Promise.resolve({ success: true, data: { rappels_de_seance: valeur } })

async function monter() {
  let r
  mount(defineComponent({ setup() { r = useRappelsDeSeance(); return () => null } }))
  await flushPromises()
  return r
}

describe('useRappelsDeSeance (front#914)', () => {
  beforeEach(() => {
    localStorage.clear()
    h.get.mockReset(); h.put.mockReset(); h.success.mockReset(); h.error.mockReset()
  })

  it('ne vaut rien avant la réponse, puis lit la valeur du serveur', async () => {
    h.get.mockReturnValue(repondre(false))
    const r = await monter()
    expect(r.actifs.value).toBeNull()
    await r.charger()
    expect(h.get).toHaveBeenCalledWith(CHEMIN)
    expect(r.actifs.value).toBe(false)
  })

  it('une lecture en échec le dit, sans inventer de valeur', async () => {
    h.get.mockRejectedValue(new Error('réseau'))
    const r = await monter()
    await r.charger()
    expect(r.actifs.value).toBeNull()
    expect(r.erreurDeLecture.value).toBe(TEXTES_RAPPELS.lectureImpossible)
  })

  it('« Réessayer » n’est offert que sur une panne passagère, jamais sur un refus ni sur un contrat rompu', async () => {
    const r = await monter()
    h.get.mockImplementation(() => Promise.reject(Object.assign(new Error('403'), { response: { status: 403 } })))
    await r.charger()
    expect(r.erreurDeLecture.value).toBe(TEXTES_RAPPELS.lectureImpossible)
    expect(r.peutReessayer.value).toBe(false)

    h.get.mockImplementation(() => Promise.reject(new Error('réseau')))
    await r.charger()
    expect(r.peutReessayer.value).toBe(true)

    h.get.mockImplementation(() => Promise.resolve({ success: true, data: {} }))
    await r.charger()
    expect(r.actifs.value).toBeNull()
    expect(r.peutReessayer.value).toBe(false)
  })

  it('annonce le choix APRÈS la réponse du serveur, avec la valeur relue, sans rien écrire dans le navigateur', async () => {
    h.get.mockReturnValue(repondre(true))
    let resoudre
    h.put.mockReturnValue(new Promise((ok) => { resoudre = ok }))
    const r = await monter()
    await r.charger()

    const enVol = r.regler(false)
    expect(h.put).toHaveBeenCalledWith(CHEMIN, { rappels_de_seance: false })
    expect(h.success).not.toHaveBeenCalled()
    resoudre({ success: true, data: { rappels_de_seance: false } })
    await enVol

    expect(r.actifs.value).toBe(false)
    expect(h.success).toHaveBeenCalledWith(TEXTES_RAPPELS.desactives)
    expect(localStorage.length).toBe(0)
  })

  it('un échec du serveur remet l’interrupteur à l’état d’avant et le dit', async () => {
    h.get.mockReturnValue(repondre(true))
    h.put.mockRejectedValue(Object.assign(new Error('500'), { userMessage: 'Le serveur ne répond pas.' }))
    const r = await monter()
    await r.charger()

    await r.regler(false)

    expect(r.actifs.value).toBe(true)
    expect(h.success).not.toHaveBeenCalled()
    expect(h.error).toHaveBeenCalledWith('Le serveur ne répond pas.')
  })

  it('aucun envoi tant que la valeur du serveur n’est pas connue', async () => {
    h.get.mockRejectedValue(new Error('réseau'))
    const r = await monter()
    await r.charger()
    await r.regler(false)
    expect(h.put).not.toHaveBeenCalled()
  })
})

describe('Les Paramètres apprenant et enseignant (front#914)', () => {
  beforeEach(() => {
    h.get.mockReset().mockReturnValue(repondre(false)); h.put.mockReset()
  })

  // L'émission de persistance locale (`change` pour l'apprenant, `save` pour l'enseignant) ne part pas : elle ne
  // sert plus qu'aux notifications par email (front#920).
  it.each([
    ['apprenant', StudentNotifications, 'Rappels de séance par courriel', 'change'],
    ['enseignant', TeacherNotifications, 'Rappels de séances', 'save'],
  ])('%s : l’interrupteur montre la valeur du SERVEUR et la règle par PUT', async (_role, Composant, libelle, persistanceLocale) => {
    h.put.mockReturnValue(repondre(true))
    const w = mount(Composant, { props: { emailNotifications: true }, global: { stubs: { BellIcon: true } } })
    await flushPromises()

    expect(w.text()).toContain(libelle)
    const interrupteur = w.find('#rappels-de-seance')
    expect(interrupteur.element.checked).toBe(false)
    expect(interrupteur.element.disabled).toBe(false)

    await interrupteur.setValue(true)
    await flushPromises()
    expect(h.put).toHaveBeenCalledWith(CHEMIN, { rappels_de_seance: true })
    expect(w.emitted(persistanceLocale)).toBeUndefined()
  })

  it.each([
    ['apprenant', StudentNotifications],
    ['enseignant', TeacherNotifications],
  ])('%s : une lecture refusée (403) est dite, sans « Réessayer » ; une panne passagère l’offre', async (_role, Composant) => {
    h.get.mockImplementation(() => Promise.reject(Object.assign(new Error('403'), { response: { status: 403 } })))
    const refus = mount(Composant, { props: { emailNotifications: true }, global: { stubs: { BellIcon: true } } })
    await flushPromises()
    expect(refus.text()).toContain(TEXTES_RAPPELS.lectureImpossible)
    expect(refus.find('.preference-relire').exists()).toBe(false)
    expect(refus.find('#rappels-de-seance').element.disabled).toBe(true)

    h.get.mockImplementation(() => Promise.reject(new Error('réseau')))
    const panne = mount(Composant, { props: { emailNotifications: true }, global: { stubs: { BellIcon: true } } })
    await flushPromises()
    expect(panne.find('.preference-relire').exists()).toBe(true)
  })
})

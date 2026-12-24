/**
 * #880 — « Rejoindre une classe » : deux motifs du 409 de POST /me/inscriptions (StudentEnrolmentService::rejoindre).
 *
 * 1. `enrolment_pending` : l'apprenant redonne le code d'une classe où son inscription attend déjà l'école. Le motif a
 *    son texte au catalogue (celui du serveur, StudentEnrolmentService.php:205), sous le champ, sans l'accuser ; jamais
 *    le générique du 409.
 * 2. `class_archived` : le catalogue dit au PERSONNEL « Désarchivez-la d'abord », une action qui lui est réservée.
 *    L'apprenant lit un texte écrit pour lui ; ce que lit le personnel ne change pas.
 *
 * Ici le VRAI client HTTP (api.js et ses intercepteurs) : seul l'adaptateur réseau est remplacé.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AxiosError } from 'axios'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/services/api'
import { REASONS } from '@/services/refusalReasons'
import { messageForReason } from '@/services/errorHandler'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import StudentJoinClass from '@/views/student/StudentJoinClass.vue'

const EN_ATTENTE = 'Votre inscription attend la validation de votre établissement.'
const ARCHIVEE_APPRENANT = 'Cette classe est archivée : elle ne reçoit plus d’inscription. Adressez-vous à votre établissement.'
const ARCHIVEE_PERSONNEL = 'Cette classe est archivée : elle ne reçoit plus d’inscription ni d’emploi du temps. Désarchivez-la d’abord.'
const PIEGE = 'Texte serveur, jamais affiché'
const stubs = { DashboardLayout: { template: '<div><slot /></div>' }, 'router-link': { template: '<a><slot /></a>' } }
let adaptateurOrigine

// Le corps arrive en TEXTE, comme du réseau : les transformations par défaut d'axios le lisent.
function repondre(status, data) {
  api.defaults.adapter = async (config) => {
    const response = { status, statusText: '', data: JSON.stringify(data), headers: { 'content-type': 'application/json' }, config }
    if (status >= 200 && status < 300) return response
    throw new AxiosError(`HTTP ${status}`, AxiosError.ERR_BAD_REQUEST, config, {}, response)
  }
}

async function rejoindreAvec(code) {
  const w = mount(StudentJoinClass, { global: { stubs } })
  await w.find('#code-inscription').setValue(code)
  await w.find('form').trigger('submit')
  await flushPromises()
  return w
}

beforeEach(() => {
  setActivePinia(createPinia())
  adaptateurOrigine = api.defaults.adapter
})
afterEach(() => {
  api.defaults.adapter = adaptateurOrigine
})

describe('#880 — enrolment_pending au catalogue des motifs', () => {
  it('le motif a son texte, celui de l’issue et du serveur', () => {
    expect(messageForReason('enrolment_pending')).toBe(EN_ATTENTE)
  })

  it('un refus DÉFINITIF : ni transitoire (aucun « Réessayer »), ni information, ni état vide', () => {
    expect(REASONS.enrolment_pending).toEqual({ categorie: 'inscriptionEnAttente', transitoire: false })
    expect(ERROR_MESSAGES.inscriptionEnAttente).toBe(EN_ATTENTE)
  })
})

describe('#880 — « Rejoindre une classe » : un 409 enrolment_pending', () => {
  it('la raison s’affiche sous le champ (#join-erreur), jamais le générique du conflit ni le texte du serveur', async () => {
    repondre(409, { success: false, message: PIEGE, reason: 'enrolment_pending' })
    const w = await rejoindreAvec('Q7RT4K')
    expect(w.find('#join-erreur').text()).toBe(EN_ATTENTE)
    expect(w.text()).not.toContain(ERROR_MESSAGES.conflict)
    expect(w.text()).not.toContain(PIEGE)
  })

  it('le champ n’est pas marqué invalide (le code est bon), aucun « Réessayer », aucune carte d’issue', async () => {
    repondre(409, { success: false, message: PIEGE, reason: 'enrolment_pending' })
    const w = await rejoindreAvec('Q7RT4K')
    const champ = w.find('#code-inscription')
    expect(champ.attributes('aria-invalid')).toBe('false')
    expect(champ.classes()).not.toContain('is-invalide')
    expect(champ.attributes('aria-describedby')).toBe('join-erreur')
    expect(w.text()).not.toMatch(/réessayer/i)
    expect(w.find('[role="status"]').text()).toBe('')
  })
})

describe('#880 — class_archived : l’apprenant lit un texte pour lui, le personnel garde le sien', () => {
  it('l’apprenant : le texte écrit pour lui, sans action réservée au personnel', async () => {
    repondre(409, { success: false, message: PIEGE, reason: 'class_archived' })
    const w = await rejoindreAvec('Q7RT4K')
    expect(w.find('#join-erreur').text()).toBe(ARCHIVEE_APPRENANT)
    expect(w.text()).not.toMatch(/désarchiv/i)
    expect(w.text()).not.toContain(PIEGE)
    expect(w.find('#code-inscription').attributes('aria-invalid')).toBe('false')
  })

  it('le personnel : le catalogue ne change pas (`class_archived` → classeArchivee, mot pour mot)', () => {
    expect(REASONS.class_archived).toEqual({ categorie: 'classeArchivee', transitoire: false })
    expect(ERROR_MESSAGES.classeArchivee).toBe(ARCHIVEE_PERSONNEL)
    expect(messageForReason('class_archived')).toBe(ARCHIVEE_PERSONNEL)
  })
})

describe('#880 — témoins : les autres motifs de l’écran ne bougent pas', () => {
  it.each([
    ['enrolment_not_active', "Votre inscription dans cette classe n'est pas active. Adressez-vous à votre établissement."],
    ['class_full', 'Cette classe est complète. Adressez-vous à votre établissement.'],
  ])('%s', async (reason, texte) => {
    repondre(409, { success: false, message: PIEGE, reason })
    const w = await rejoindreAvec('Q7RT4K')
    expect(w.find('#join-erreur').text()).toBe(texte)
  })

  it('le même 409 SANS motif garde le texte générique du conflit', async () => {
    repondre(409, { success: false, message: PIEGE })
    const w = await rejoindreAvec('Q7RT4K')
    expect(w.find('#join-erreur').text()).toBe(ERROR_MESSAGES.conflict)
  })
})

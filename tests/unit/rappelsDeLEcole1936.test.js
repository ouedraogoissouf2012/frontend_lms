/**
 * lms_backend#1936 (R4) : la carte « Rappels de séance » des Paramètres de la gestion. Les rappels de l'école et son
 * fuseau horaire sont lus et écrits sur le SERVEUR (`/lms/rappels/reglages`, `/lms/ecole/fuseau`) ; l'administration
 * règle, le coordinateur consulte. Rien n'est inventé avant la réponse, rien n'est annoncé comme enregistré sans
 * l'être, et seule la section modifiée est écrite.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const h = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), success: vi.fn(), error: vi.fn() }))
vi.mock('@/services/api', () => ({ default: { get: (...a) => h.get(...a), put: (...a) => h.put(...a) } }))
vi.mock('@/composables/useToast', () => ({ toast: { success: (...a) => h.success(...a), error: (...a) => h.error(...a) } }))

import SettingsRappelsDeLEcole from '@/components/admin/SettingsRappelsDeLEcole.vue'
import { TEXTES_REGLAGES } from '@/composables/useReglagesDeLEcole'
import { regleLesReglagesDeLEcole, voitLesReglagesDeLEcole } from '@/constants/rappelsDeLEcole'

const RAPPELS = '/lms/rappels/reglages'
const FUSEAU = '/lms/ecole/fuseau'
const DEFAUT = Object.freeze({
  actifs: true, premier_rappel_minutes: 1440, second_rappel_minutes: 15,
  apprenants: true, enseignant: true, facultatives: true,
})
const corps = (data) => ({ success: true, data })

function lectures(rappels = DEFAUT, zone = 'Africa/Abidjan') {
  h.get.mockImplementation(async (chemin) => (chemin === RAPPELS ? corps({ ...rappels }) : corps({ zone })))
}

/** Le PUT relit ce qu'il reçoit, comme le serveur. */
function ecrituresRelues() {
  h.put.mockImplementation(async (_chemin, donnees) => corps({ ...donnees }))
}

async function monter(peutRegler) {
  const w = mount(SettingsRappelsDeLEcole, {
    props: { peutRegler },
    global: { stubs: { BaseButton: { props: ['disabled', 'loading'], template: '<button :disabled="disabled"><slot /></button>' } } },
  })
  await flushPromises()
  return w
}

const champ = (w, id) => w.find(`#${id}`).element
const enregistrer = (w) => w.findAll('button').find((b) => b.text() === 'Enregistrer')

describe('La carte des rappels de l’école (lms_backend#1936, R4)', () => {
  beforeEach(() => {
    h.get.mockReset()
    h.put.mockReset()
    h.success.mockReset()
    h.error.mockReset()
    lectures()
    ecrituresRelues()
  })

  it('l’admin lit le serveur, choisit 12 h et GMT+1, et chaque section part en PUT ; le toast suit la réponse', async () => {
    const w = await monter(true)
    expect(h.get).toHaveBeenCalledWith(RAPPELS)
    expect(h.get).toHaveBeenCalledWith(FUSEAU)
    expect(champ(w, 'rappels-ecole-premier').value).toBe('1440')
    expect(champ(w, 'rappels-ecole-fuseau').value).toBe('Africa/Abidjan')
    expect(enregistrer(w).element.disabled).toBe(true)

    await w.find('#rappels-ecole-premier').setValue('720')
    await w.find('#rappels-ecole-fuseau').setValue('Africa/Lagos')
    expect(w.find('[data-test="apercu-des-rappels"]').text()).toContain('Le mercredi 20 janvier à 22:00, heure de Cotonou (GMT+1)')
    await enregistrer(w).trigger('click')
    await flushPromises()

    expect(h.put).toHaveBeenCalledWith(RAPPELS, { ...DEFAUT, premier_rappel_minutes: 720 })
    expect(h.put).toHaveBeenCalledWith(FUSEAU, { zone: 'Africa/Lagos' })
    expect(h.success).toHaveBeenCalledWith(TEXTES_REGLAGES.enregistres)
    expect(enregistrer(w).element.disabled).toBe(true)
  })

  it('seule la section modifiée est écrite', async () => {
    const w = await monter(true)
    await w.find('#rappels-ecole-fuseau').setValue('Africa/Lagos')
    await enregistrer(w).trigger('click')
    await flushPromises()

    expect(h.put).toHaveBeenCalledTimes(1)
    expect(h.put).toHaveBeenCalledWith(FUSEAU, { zone: 'Africa/Lagos' })
  })

  it('une écriture refusée garde la saisie et le dit ; rien n’est annoncé comme enregistré', async () => {
    h.put.mockRejectedValue(Object.assign(new Error('refus'), { response: { status: 422 } }))
    const w = await monter(true)
    await w.find('#rappels-ecole-second').setValue('30')
    await enregistrer(w).trigger('click')
    await flushPromises()

    expect(h.success).not.toHaveBeenCalled()
    expect(h.error).toHaveBeenCalledWith(TEXTES_REGLAGES.ecritureImpossible)
    expect(champ(w, 'rappels-ecole-second').value).toBe('30')
    expect(enregistrer(w).element.disabled).toBe(false)
  })

  it('rappels coupés : délais et destinataires désactivés, le fuseau reste réglable', async () => {
    const w = await monter(true)
    await w.find('#rappels-ecole-actifs').setValue(false)

    expect(champ(w, 'rappels-ecole-premier').closest('fieldset').disabled).toBe(true)
    expect(champ(w, 'rappels-ecole-fuseau').disabled).toBe(false)
    expect(w.find('[data-test="apercu-des-rappels"]').text()).toContain('aucun courriel ne part')
  })

  it('le coordinateur consulte : les valeurs du serveur, tout désactivé, aucun bouton', async () => {
    lectures({ ...DEFAUT, premier_rappel_minutes: 720 }, 'Africa/Lagos')
    const w = await monter(false)

    expect(champ(w, 'rappels-ecole-premier').value).toBe('720')
    expect(champ(w, 'rappels-ecole-fuseau').value).toBe('Africa/Lagos')
    for (const id of ['rappels-ecole-actifs', 'rappels-ecole-fuseau']) expect(champ(w, id).disabled).toBe(true)
    expect(champ(w, 'rappels-ecole-premier').closest('fieldset').disabled).toBe(true)
    expect(enregistrer(w)).toBeUndefined()
    expect(w.text()).toContain('Seule l’administration de l’école modifie ces réglages')
  })

  it('avant la réponse, aucune valeur n’est inventée ; une réponse hors contrat est une erreur sans « Réessayer »', async () => {
    let repondre
    h.get.mockImplementation((chemin) => (chemin === RAPPELS
      ? Promise.resolve(corps({ ...DEFAUT }))
      : new Promise((r) => { repondre = r })))
    const w = mount(SettingsRappelsDeLEcole, { props: { peutRegler: true } })
    expect(w.find('#rappels-ecole-premier').exists()).toBe(false)
    expect(w.text()).toContain('Chargement des réglages')

    repondre(corps({ zone: 'Europe/Paris' }))
    await flushPromises()
    expect(w.find('#rappels-ecole-premier').exists()).toBe(false)
    expect(w.find('[role="alert"]').text()).toContain(TEXTES_REGLAGES.lectureImpossible)
    expect(w.find('[role="alert"] button').exists()).toBe(false)
  })

  it('une panne passagère offre « Réessayer », qui relit le serveur', async () => {
    h.get.mockRejectedValueOnce(Object.assign(new Error('panne'), { response: { status: 503 } }))
    const w = await monter(true)
    const relire = w.find('[role="alert"] button')
    expect(relire.text()).toBe('Réessayer')

    await relire.trigger('click')
    await flushPromises()
    expect(champ(w, 'rappels-ecole-premier').value).toBe('1440')
  })

  it.each([
    ['admin', true, true],
    ['superAdmin', true, true],
    ['coordinateur', true, false],
    ['enseignant', false, false],
    ['etudiant', false, false],
    ['supradmin', false, false],
  ])('%s : voit la carte = %s, la règle = %s', (role, voit, regle) => {
    expect(voitLesReglagesDeLEcole({ role })).toBe(voit)
    expect(regleLesReglagesDeLEcole({ role })).toBe(regle)
  })
})

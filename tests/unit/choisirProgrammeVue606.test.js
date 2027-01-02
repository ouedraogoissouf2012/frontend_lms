/**
 * #606, 2ᵉ PR — l'écran « Sessions de formation » : la formation d'une session se choisit dans un <select> rempli par
 * `GET /programs` ; un échec de lecture désactive la création, sans champ numérique de repli ; la borne de lecture est
 * dite. Le composable est doublé (sa logique est testée dans choisirProgramme606.test.js).
 *
 * #867-b (modification DÉCLARÉE, décision du user du 23/12) : le formulaire vit dans la fenêtre « Nouvelle session »,
 * ouverte par son bouton ; la formation présélectionnée est celle que la fenêtre « Nouvelle formation » vient de créer.
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

let etat
// #784 : la période se crée par useCreationDePeriode, qui appelle le service (la page ne fait que la recevoir).
const createPeriod = vi.fn(async () => ({ success: true, data: { id: 9, libelle: 'Session fictive' } }))
const createProgram = vi.fn(async () => ({ success: true, data: { id: 12, titre: 'OHADA', version: 2 } }))
vi.mock('@/services/trainingSessions', () => ({
  trainingSessionsService: { createPeriod: (...a) => createPeriod(...a), createProgram: (...a) => createProgram(...a) },
}))
vi.mock('@/composables/useAdminTrainingSessions', async (orig) => ({
  ...(await orig()),
  useAdminTrainingSessions: () => etat,
}))

import AdminTrainingSessions from '@/views/admin/AdminTrainingSessions.vue'
import { PROGRAMMES_PAGES_MAX } from '@/composables/useAdminTrainingSessions'

const P = (id, titre, version = 1) => ({ id, titre, version })

const cliquer = async (w, texte) => {
  await w.findAll('button').find((b) => b.text().trim() === texte).trigger('click')
  await flushPromises()
}

/** L'écran monté, la fenêtre « Nouvelle session » ouverte (#867-b). */
async function monter() {
  const w = mount(AdminTrainingSessions, { global: { stubs: { DashboardLayout: { template: '<div><slot /></div>' }, ContentLoader: true } } })
  await flushPromises()
  await cliquer(w, 'Nouvelle session')
  return w
}

beforeEach(() => {
  etat = {
    periodes: ref([]), loading: ref(false), error: ref(''), notice: ref(''), page: ref(1), lastPage: ref(1),
    programmeNouveauId: ref(null), estOccupee: () => false, voirArchivees: ref(false),
    programmes: ref([P(3, 'Alpha'), P(12, 'OHADA', 2)]), programmesErreur: ref(''), programmesTronques: ref(false),
    load: vi.fn(), formationCreee: vi.fn(), periodeCreee: vi.fn(), transitionner: vi.fn(),
    basculerArchivees: vi.fn(), chargerProgrammes: vi.fn(async () => true),
  }
})

describe('#606 — l’écran : la formation se choisit dans une liste', () => {
  it('un <select> ÉTIQUETÉ « Formation (programme) », ses options, et plus aucun champ numérique', async () => {
    const w = await monter()
    const select = w.find('select#program_id')
    expect(select.exists()).toBe(true)
    expect(w.find('label[for="program_id"]').text()).toBe('Formation (programme)')
    expect(select.findAll('option').map((o) => o.text())).toEqual(['Choisissez une formation', 'Alpha', 'OHADA (version 2)'])
    expect(w.find('input[type="number"]#program_id').exists()).toBe(false)
    expect(etat.chargerProgrammes).toHaveBeenCalledTimes(1)
  })

  it('le programme choisi part en nombre dans la création de la session', async () => {
    const w = await monter()
    await w.find('select#program_id').setValue('12')
    await w.find('#libelle').setValue('Session fictive')
    await w.find('form.creation-periode').trigger('submit')
    await flushPromises()
    expect(createPeriod).toHaveBeenCalledWith(expect.objectContaining({ program_id: 12, libelle: 'Session fictive' }))
    expect(etat.periodeCreee).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }))
  })

  // #783 : la formation créée est choisie ; #867-b : elle se crée dans sa fenêtre, « Nouvelle session » la présélectionne.
  it('le programme qu’on vient de créer est choisi', async () => {
    const w = await monter()
    await cliquer(w, 'Annuler')
    await cliquer(w, 'Nouvelle formation')
    await w.find('#titre').setValue('OHADA')
    await w.find('form.creation-formation').trigger('submit')
    await flushPromises()
    await cliquer(w, 'Nouvelle session')
    expect(w.find('select#program_id').element.value).toBe('12')
  })

  it('un échec de lecture : le message, la liste et « Créer la période » désactivés, aucun champ de repli', async () => {
    etat.programmes.value = []
    etat.programmesErreur.value = ERROR_MESSAGES.server
    const w = await monter()
    expect(w.find('.programmes-erreur').text()).toBe(ERROR_MESSAGES.server)
    expect(w.find('select#program_id').attributes('disabled')).toBeDefined()
    // #784 (R1), RENVERSÉ et déclaré : aria-disabled, pas disabled ; le bouton garde le focus et sa raison est dite.
    const creer = w.find('form.creation-periode').find('button[type="submit"]')
    expect(creer.attributes('aria-disabled')).toBe('true')
    expect(w.find(`#${creer.attributes('aria-describedby')}`).text()).toContain("la liste des formations n'a pas pu être lue")
    expect(w.find('input#program_id').exists()).toBe(false)
  })

  it('la borne atteinte : l’écran le dit, sans prétendre lister tout', async () => {
    etat.programmesTronques.value = true
    const w = await monter()
    expect(w.text()).toContain(`Seules les ${PROGRAMMES_PAGES_MAX * 100} premières formations sont proposées`)
  })
})

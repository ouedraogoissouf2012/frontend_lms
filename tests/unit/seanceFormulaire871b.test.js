/**
 * #871-b (recette du 22/12) — le formulaire d'une séance dit sa fin et son responsable.
 *
 * - SEA07 : « Fin prévue à 12 h (durée 2 h) », lue des champs, au lieu de l'opération « début + 2 h ». Sans fin
 *   saisie, la durée retenue est celle du serveur (`SeanceCalendarProjection::DUREE_SUPPOSEE_HEURES`, 2 h).
 * - SEA01 : « Enseignant responsable », proposé à partir de la classe et de la matière : la règle du serveur
 *   (`ResponsableDeSeance::pourLaCreation`, lms#1908). Un enseignant anime la séance qu'il crée ; la gestion
 *   programme pour le formateur désigné au couple classe + matière (`matieres_disponibles[].enseignants` de la fiche
 *   locale de la classe) ; sinon aucun, et la séance reste à la gestion. Le CHOIX du responsable attend le serveur
 *   (lms_backend#1941) : l'écran le dit, il ne le choisit pas.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({ createSeance: vi.fn(), updateSeance: vi.fn(), details: vi.fn(), role: { valeur: 'admin' } }))
vi.mock('@/services/lmsSeances', () => ({
  lmsSeancesService: { createSeance: (...a) => m.createSeance(...a), updateSeance: (...a) => m.updateSeance(...a) },
}))
vi.mock('@/services/lms', () => ({ default: { getClasseDetailsLocal: (...a) => m.details(...a) } }))
vi.mock('@/services/cache', () => ({ clearCache: vi.fn(), clearCacheByPrefix: vi.fn() }))
vi.mock('@/services/api', () => ({ auth: { getUser: () => ({ id: 1, role: m.role.valeur }) } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { role: m.role.valeur } }) }))
vi.mock('@/stores/visio', () => ({ useVisioStore: () => ({ joinVisio: vi.fn() }) }))

import SeanceCreateAction from '@/components/seances/SeanceCreateAction.vue'
import SeanceEditAction from '@/components/seances/SeanceEditAction.vue'
import { isoAvecDecalage } from '@/utils/dateLocale'

const CATALOGUE = [
  { id: 5, nom: 'Mathématiques', source: 'lms_local', classes: [{ id: 11, nom: '6e A' }, { id: 12, nom: '6e B' }] },
  { id: 6, nom: 'Physique', source: 'lms_local', classes: [{ id: 11, nom: '6e A' }] },
]
// La fiche LOCALE de la classe 11 (LocalClasseDetailsReader::programme) : Mathématiques a sa formatrice, Physique aucun.
const FICHE_11 = {
  success: true,
  data: {
    classe: { id: 11, nom: '6e A' },
    matieres_disponibles: [
      { id: 5, nom: 'Mathématiques', enseignants: [{ id: 40, nom: 'Awa Koné' }] },
      { id: 6, nom: 'Physique', enseignants: [] },
    ],
  },
}

const monterCreation = () => mount(SeanceCreateAction, { props: { matieres: CATALOGUE }, global: { stubs: { teleport: true } } })
async function ouvrir(w) {
  await flushPromises()
  await w.find('button.btn-create').trigger('click')
}
const finPrevue = (w) => w.find('[data-test="fin-prevue"]')
const responsable = (w) => w.find('[data-test="responsable-prevu"]')

beforeEach(() => {
  Object.values(m).forEach((f) => typeof f === 'function' && f.mockReset())
  m.role.valeur = 'admin'
  m.details.mockResolvedValue(FICHE_11)
})

describe('SEA07 — les deux formulaires le disent, en direct', () => {
  it('Nouvelle séance : la fin prévue suit le début, puis la fin saisie', async () => {
    const w = monterCreation()
    await ouvrir(w)
    expect(finPrevue(w).text()).toBe('Sans fin saisie, la séance durera 2 h.')
    await w.find('input[name="debut"]').setValue('2026-12-26T10:00')
    expect(finPrevue(w).text()).toBe('Fin prévue à 12 h (durée 2 h). Saisissez une fin pour la changer.')
    await w.find('input[name="fin"]').setValue('2026-12-26T11:30')
    expect(finPrevue(w).text()).toBe('Fin prévue à 11 h 30 (durée 1 h 30).')
    expect(finPrevue(w).attributes('aria-live')).toBe('polite')
    expect(w.text()).not.toContain('début + 2 h')
  })

  it('Modifier : la fin prévue de la séance ouverte', async () => {
    const seance = {
      id: 77, titre: 'Fractions', date_debut: isoAvecDecalage('2026-12-26T10:00'), date_fin: null, can_be_edited: true,
      matiere: { id: 5, nom: 'Mathématiques' }, classe: { id: 11, nom: '6e A' }, visio_enabled: false,
    }
    const w = mount(SeanceEditAction, { props: { seance }, global: { stubs: { teleport: true } } })
    await w.findAll('button').find((b) => b.text().trim() === 'Modifier').trigger('click')
    await flushPromises()
    expect(finPrevue(w).text()).toBe('Fin prévue à 12 h (durée 2 h). Saisissez une fin pour la changer.')
    expect(w.text()).not.toContain('début + 2 h')
  })
})

describe('SEA01 — Nouvelle séance : « Enseignant responsable », proposé à partir de la classe et de la matière', () => {
  it('le libellé est là, et la consigne tant que la classe n’est pas choisie (#871-c : la classe d’abord)', async () => {
    const w = monterCreation()
    await ouvrir(w)
    expect(responsable(w).text()).toContain('Enseignant responsable')
    expect(responsable(w).text()).toContain('Choisissez la classe et la matière.')
    expect(m.details).not.toHaveBeenCalled()
  })

  it('la gestion : le formateur désigné au couple classe + matière, lu dans la fiche locale de la classe', async () => {
    const w = monterCreation()
    await ouvrir(w)
    await w.find('select[name="matiere"]').setValue('5')
    await w.find('select[name="classe"]').setValue('11')
    await flushPromises()
    expect(m.details).toHaveBeenCalledWith(11)
    expect(responsable(w).text()).toContain('Awa Koné')
  })

  it('aucun formateur désigné : la séance restera à la gestion, dit tel quel', async () => {
    const w = monterCreation()
    await ouvrir(w)
    await w.find('select[name="matiere"]').setValue('6')
    await w.find('select[name="classe"]').setValue('11')
    await flushPromises()
    expect(responsable(w).text()).toContain('Aucun enseignant désigné pour cette matière dans cette classe')
    expect(responsable(w).text()).toContain('la séance restera à la gestion')
  })

  it('« Sans classe » choisi (#871-c : un choix explicite) : aucun responsable, sans lecture', async () => {
    const w = monterCreation()
    await ouvrir(w)
    await w.find('select[name="classe"]').setValue('sans-classe')
    await w.find('select[name="matiere"]').setValue('5')
    await flushPromises()
    expect(responsable(w).text()).toContain('Sans classe, aucun enseignant n’est désigné : la séance restera à la gestion.')
    expect(m.details).not.toHaveBeenCalled()
  })

  it('la fiche de la classe n’est lue qu’une fois ; changer de matière relit la même', async () => {
    const w = monterCreation()
    await ouvrir(w)
    await w.find('select[name="matiere"]').setValue('5')
    await w.find('select[name="classe"]').setValue('11')
    await flushPromises()
    await w.find('select[name="matiere"]').setValue('6')
    await w.find('select[name="classe"]').setValue('11')
    await flushPromises()
    expect(m.details).toHaveBeenCalledTimes(1)
    expect(responsable(w).text()).toContain('Aucun enseignant désigné')
  })

  it('une lecture refusée ne fabrique personne : le serveur le retiendra à la création', async () => {
    m.details.mockRejectedValue(Object.assign(new Error('refus'), { response: { status: 403 } }))
    const w = monterCreation()
    await ouvrir(w)
    await w.find('select[name="matiere"]').setValue('5')
    await w.find('select[name="classe"]').setValue('11')
    await flushPromises()
    expect(responsable(w).text()).toContain('L’enseignant désigné n’a pas pu être lu ; il sera retenu à la création.')
    expect(responsable(w).text()).not.toContain('Awa Koné')
  })

  it('une réponse arrivée après un changement de classe ne s’affiche pas pour la nouvelle', async () => {
    let rendre
    m.details.mockImplementationOnce(() => new Promise((r) => { rendre = r }))
    m.details.mockResolvedValueOnce({ success: true, data: { matieres_disponibles: [{ id: 5, enseignants: [{ id: 41, nom: 'Paul Yao' }] }] } })
    const w = monterCreation()
    await ouvrir(w)
    await w.find('select[name="matiere"]').setValue('5')
    await w.find('select[name="classe"]').setValue('11')
    await w.find('select[name="classe"]').setValue('12')
    await flushPromises()
    rendre(FICHE_11)
    await flushPromises()
    expect(responsable(w).text()).toContain('Paul Yao')
    expect(responsable(w).text()).not.toContain('Awa Koné')
  })

  it('un enseignant anime la séance qu’il crée : « Vous », sans lecture', async () => {
    m.role.valeur = 'enseignant'
    const w = monterCreation()
    await ouvrir(w)
    await w.find('select[name="matiere"]').setValue('5')
    await w.find('select[name="classe"]').setValue('11')
    await flushPromises()
    expect(responsable(w).text()).toContain('Vous')
    expect(m.details).not.toHaveBeenCalled()
  })
})

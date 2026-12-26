/**
 * #913 (R5', lms_backend#1958) — la séance facultative, côté écran. Contrat serveur (fusionné) : `facultative`
 * (`sometimes|boolean`) à la création et à la modification LOCALES ; absent, la séance reste obligatoire à la création
 * et garde sa valeur à la modification ; toutes les projections rendent `facultative` (toujours faux pour KLASSCI).
 *
 * - « Nouvelle séance » et « Modifier » offrent la case « Séance facultative ». Ces formulaires n'existent que pour une
 *   séance LOCALE (catalogue `lms_local`, `can_be_edited`) : la case n'apparaît donc jamais pour KLASSCI.
 * - Une case que personne n'a touchée, à la création, ne dit rien au serveur ; à la modification, elle part avec la
 *   valeur connue de la séance ; une valeur inconnue n'est jamais supposée (rien n'est envoyé).
 * - Un 422 sur `facultative` est rattaché à la case, jamais affiché tel quel (D0).
 * - Le badge « Facultatif » : seul `facultative === true` l'affiche, sur les trois cartes, la fenêtre de l'emploi du
 *   temps et la fiche de la séance.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({ createSeance: vi.fn(), updateSeance: vi.fn(), fetchTeacherMatieres: vi.fn(), details: vi.fn() }))
vi.mock('@/services/lmsSeances', () => ({
  lmsSeancesService: { createSeance: (...a) => m.createSeance(...a), updateSeance: (...a) => m.updateSeance(...a) },
}))
vi.mock('@/services/teacherReferentials', () => ({ fetchTeacherMatieres: (...a) => m.fetchTeacherMatieres(...a) }))
vi.mock('@/services/lms', () => ({ default: { getClasseDetailsLocal: (...a) => m.details(...a) } }))
vi.mock('@/services/cache', () => ({ clearCache: vi.fn(), clearCacheByPrefix: vi.fn() }))
vi.mock('@/services/api', () => ({ auth: { getUser: () => ({ id: 1, role: 'enseignant' }) } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { role: 'enseignant' } }) }))
vi.mock('@/stores/visio', () => ({ useVisioStore: () => ({ joinVisio: vi.fn() }) }))

import SeanceCreateAction from '@/components/seances/SeanceCreateAction.vue'
import SeanceEditAction from '@/components/seances/SeanceEditAction.vue'
import SeanceFacultativeBadge from '@/components/seances/SeanceFacultativeBadge.vue'
import SeanceCard from '@/components/seances/SeanceCard.vue'
import CoordinatorSeanceCard from '@/components/seances/CoordinatorSeanceCard.vue'
import SeancesList from '@/components/admin/SeancesList.vue'
import EventSeanceDetails from '@/components/calendar/EventSeanceDetails.vue'
import SeanceDetailsHeader from '@/components/seances/SeanceDetailsHeader.vue'
import { MESSAGES_SEANCE, lireRefusSeance } from '@/utils/seanceForm'
import { isoAvecDecalage } from '@/utils/dateLocale'

const SERVEUR = 'Texte fictif du serveur, jamais montré'
const LOCAL = [{ id: 5, nom: 'Maths', source: 'lms_local', classes: [{ id: 11, nom: '6e A' }] }]
const PROG = { date: '2026-12-28', heure_debut: '2026-12-28T08:00:00Z', heure_fin: '2026-12-28T10:00:00Z' }
const seance = (extra = {}) => ({
  id: 77, titre: 'Fractions', date_debut: isoAvecDecalage('2026-12-28T08:30'), date_fin: null, type_seance: 'td',
  matiere: { id: 5, nom: 'Maths' }, classe: { id: 11, nom: '6e A' }, enseignant: { nom: 'E' }, visio_enabled: false,
  programmation: PROG, ...extra,
})
const global = { stubs: { teleport: true, CoordinatorVisioPanel: true, VisioManager: true } }
const caseFacultative = (w) => w.find('input[type="checkbox"][name="facultative"]')

beforeEach(() => {
  for (const f of [m.createSeance, m.updateSeance, m.fetchTeacherMatieres, m.details]) f.mockReset()
  m.fetchTeacherMatieres.mockResolvedValue(LOCAL)
  m.details.mockResolvedValue({ success: true, data: { matieres_disponibles: [] } })
})

describe('#913 — « Nouvelle séance » : la case « Séance facultative »', () => {
  async function ouvrirEtRemplir() {
    const w = mount(SeanceCreateAction, { props: { matieres: LOCAL }, global })
    await w.find('button.btn-create').trigger('click')
    await w.find('select[name="classe"]').setValue('11')
    await w.find('select[name="matiere"]').setValue('5')
    await w.find('input[name="titre"]').setValue('Révision')
    await w.find('input[name="debut"]').setValue('2026-12-28T08:30')
    return w
  }

  it('offerte, libellée « Séance facultative », non cochée à l’ouverture', async () => {
    const w = await ouvrirEtRemplir()
    const c = caseFacultative(w)
    expect(c.exists()).toBe(true)
    expect(c.element.checked).toBe(false)
    expect(c.element.closest('label')?.textContent).toContain('Séance facultative')
  })

  it('cochée : la séance part `facultative: true`', async () => {
    m.createSeance.mockResolvedValue({ id: 42, facultative: true })
    const w = await ouvrirEtRemplir()
    await caseFacultative(w).setValue(true)
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(m.createSeance.mock.calls[0][0]).toMatchObject({ facultative: true })
  })

  it('jamais touchée : la charge ne dit rien (le serveur la tient pour obligatoire)', async () => {
    m.createSeance.mockResolvedValue({ id: 42 })
    const w = await ouvrirEtRemplir()
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(m.createSeance).toHaveBeenCalledTimes(1)
    expect(m.createSeance.mock.calls[0][0]).not.toHaveProperty('facultative')
  })

  it('un 422 sur `facultative` : notre message sous la case, jamais le texte du serveur', async () => {
    m.createSeance.mockRejectedValue({ response: { status: 422, data: { message: SERVEUR } }, fieldErrors: { facultative: [SERVEUR] } })
    const w = await ouvrirEtRemplir()
    await caseFacultative(w).setValue(true)
    await w.find('form').trigger('submit')
    await flushPromises()
    const champ = caseFacultative(w).element.closest('.form-champ')
    expect(champ?.textContent).toContain(MESSAGES_SEANCE.facultative)
    expect(w.text()).not.toContain(SERVEUR)
  })
})

describe('#913 — « Modifier » : la case reprend la séance', () => {
  async function ouvrir(s) {
    const w = mount(SeanceEditAction, { props: { seance: s }, global })
    await w.findAll('button').find((b) => b.text().trim() === 'Modifier').trigger('click')
    await flushPromises()
    return w
  }
  async function enregistrer(w) {
    m.updateSeance.mockResolvedValue({ id: 77 })
    await w.find('form').trigger('submit')
    await flushPromises()
    return m.updateSeance.mock.calls[0][1]
  }

  it('séance facultative : la case est cochée, et la valeur repart telle quelle', async () => {
    const w = await ouvrir(seance({ can_be_edited: true, facultative: true }))
    expect(caseFacultative(w).element.checked).toBe(true)
    expect(await enregistrer(w)).toMatchObject({ facultative: true })
  })

  it('décochée : la séance redevient obligatoire (`facultative: false`)', async () => {
    const w = await ouvrir(seance({ can_be_edited: true, facultative: true }))
    await caseFacultative(w).setValue(false)
    expect(await enregistrer(w)).toMatchObject({ facultative: false })
  })

  it('séance obligatoire : la case non cochée ; cochée, la séance devient facultative', async () => {
    const w = await ouvrir(seance({ can_be_edited: true, facultative: false }))
    expect(caseFacultative(w).element.checked).toBe(false)
    await caseFacultative(w).setValue(true)
    expect(await enregistrer(w)).toMatchObject({ facultative: true })
  })

  it('valeur inconnue (champ absent de la carte) : rien n’est supposé, rien n’est envoyé', async () => {
    const w = await ouvrir(seance({ can_be_edited: true }))
    expect(caseFacultative(w).element.checked).toBe(false)
    expect(await enregistrer(w)).not.toHaveProperty('facultative')
  })
})

describe('#913 — un refus sur `facultative` se rattache à la case', () => {
  it('lireRefusSeance : notre message, au champ `facultative`', () => {
    expect(typeof MESSAGES_SEANCE.facultative).toBe('string')
    expect(MESSAGES_SEANCE.facultative.length).toBeGreaterThan(0)
    expect(lireRefusSeance({ fieldErrors: { facultative: [SERVEUR] } }).erreurs).toEqual({ facultative: MESSAGES_SEANCE.facultative })
  })
})

describe('#913 — le badge « Facultatif »', () => {
  it('seul `true` l’affiche ; faux ou absent : rien', () => {
    expect(mount(SeanceFacultativeBadge, { props: { facultative: true } }).text()).toBe('Facultatif')
    expect(mount(SeanceFacultativeBadge, { props: { facultative: false } }).text()).toBe('')
    expect(mount(SeanceFacultativeBadge).text()).toBe('')
  })

  const lieux = [
    ['carte de l’enseignant (SeanceCard)', (s) => mount(SeanceCard, { props: { seance: s, isEnseignant: true }, global })],
    ['carte du coordinateur (CoordinatorSeanceCard)', (s) => mount(CoordinatorSeanceCard, { props: { seance: s }, global })],
    ['liste de la gestion (SeancesList)', (s) => mount(SeancesList, { props: { seances: [s] }, global })],
    ['fenêtre de l’emploi du temps (EventSeanceDetails)', (s) => mount(EventSeanceDetails, { props: { eventData: s }, global })],
    ['fiche de la séance (SeanceDetailsHeader)', (s) => mount(SeanceDetailsHeader, { props: { seance: s }, global })],
  ]

  it.each(lieux)('%s : « Facultatif » sur la séance facultative, rien sur l’ordinaire ni sans valeur', (_, monter) => {
    expect(monter(seance({ facultative: true })).text()).toContain('Facultatif')
    expect(monter(seance({ facultative: false })).text()).not.toContain('Facultatif')
    expect(monter(seance()).text()).not.toContain('Facultatif')
  })
})

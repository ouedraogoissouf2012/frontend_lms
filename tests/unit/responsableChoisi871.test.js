/**
 * #871 (lms_backend#1941, point 3) — « Enseignant responsable » : la gestion le CHOISIT, en création et en
 * modification, parmi les éligibles du couple classe + matière que le serveur rend
 * (`GET /lms/seances/responsables-eligibles` : `data[] {id, nom, activation_en_attente}`,
 * `meta.responsable_propose_id`). Décision du user du 01/01/2027 :
 * - la gestion (admin, coordinateur) choisit parmi les éligibles, ou « Aucun (la gestion) » (`null`) ; à la création le
 *   champ est prérempli par le responsable PROPOSÉ, à la modification par l'ACTUEL ;
 * - la liste est relue quand la classe ou la matière change ;
 * - un enseignant qui crée sa séance en reste responsable : aucun champ, aucune lecture, rien n'est envoyé ;
 * - refus lisibles : 422 `responsable_non_eligible` (sous le champ, la liste relue), 409 du nouveau responsable pris.
 * Le choix ne part que si la liste est connue ; à la modification, seulement s'il CHANGE (champ absent : inchangé).
 */
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({
  createSeance: vi.fn(), updateSeance: vi.fn(), eligibles: vi.fn(), fetchTeacherMatieres: vi.fn(), role: { valeur: 'admin' },
}))
vi.mock('@/services/lmsSeances', () => ({
  lmsSeancesService: {
    createSeance: (...a) => m.createSeance(...a),
    updateSeance: (...a) => m.updateSeance(...a),
    getResponsablesEligibles: (...a) => m.eligibles(...a),
  },
}))
vi.mock('@/services/teacherReferentials', () => ({ fetchTeacherMatieres: (...a) => m.fetchTeacherMatieres(...a) }))
vi.mock('@/services/cache', () => ({ clearCache: vi.fn(), clearCacheByPrefix: vi.fn() }))
vi.mock('@/services/api', () => ({ auth: { getUser: () => ({ id: 1, role: m.role.valeur }) } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { role: m.role.valeur } }) }))
vi.mock('@/stores/visio', () => ({ useVisioStore: () => ({ joinVisio: vi.fn() }) }))

import SeanceCreateAction from '@/components/seances/SeanceCreateAction.vue'
import SeanceEditAction from '@/components/seances/SeanceEditAction.vue'
import { isoAvecDecalage } from '@/utils/dateLocale'
import { messageForReason } from '@/services/errorHandler'

const CATALOGUE = [
  { id: 5, nom: 'Mathématiques', source: 'lms_local', classes: [{ id: 11, nom: '6e A' }, { id: 12, nom: '6e B' }] },
  { id: 6, nom: 'Physique', source: 'lms_local', classes: [{ id: 11, nom: '6e A' }] },
]
const AWA = { id: 40, nom: 'Awa Koné', activation_en_attente: false }
const PAUL = { id: 41, nom: 'Paul Yao', activation_en_attente: true }
const LISTE = { eligibles: [AWA, PAUL], proposeId: 40 }
const AUCUN = 'Aucun (la gestion)'
const CODE_BRUT = /[a-z]+_[a-z_]+/

const champ = (w) => w.find('[data-test="responsable-prevu"]')
const select = (w) => w.find('select[name="responsable"]')
const options = (w) => select(w).findAll('option').map((o) => o.text().trim())
const choisi = (w) => select(w).element.selectedOptions[0]?.textContent.trim()
async function choisir(w, libelle) {
  const s = select(w)
  s.element.selectedIndex = options(w).indexOf(libelle)
  await s.trigger('change')
}
const refus = (status, reason, extra = {}) => ({ response: { status, data: { success: false, message: 'Texte du serveur', reason, ...extra } } })

async function creation() {
  const w = mount(SeanceCreateAction, { props: { matieres: CATALOGUE }, global: { stubs: { teleport: true } } })
  await flushPromises()
  await w.find('button.btn-create').trigger('click')
  return w
}
async function couple(w, classe = '11', matiere = '5') {
  await w.find('select[name="classe"]').setValue(classe)
  await w.find('select[name="matiere"]').setValue(matiere)
  await flushPromises()
}
async function creer(w) {
  await w.find('input[name="titre"]').setValue('Révision')
  await w.find('input[name="debut"]').setValue('2027-01-05T10:00')
  await w.find('form').trigger('submit')
  await flushPromises()
  return m.createSeance.mock.calls.at(-1)?.[0]
}

const SEANCE = {
  id: 77, titre: 'Fractions', date_debut: isoAvecDecalage('2027-01-05T10:00'), date_fin: null, can_be_edited: true,
  matiere: { id: 5, nom: 'Mathématiques' }, classe: { id: 11, nom: '6e A' }, visio_enabled: false,
  enseignant: { id: 40, nom: 'Awa Koné', prenom: '', activation_en_attente: false },
}
async function modification(seance = SEANCE) {
  const w = mount(SeanceEditAction, { props: { seance }, global: { stubs: { teleport: true } } })
  await w.findAll('button').find((b) => b.text().trim() === 'Modifier').trigger('click')
  await flushPromises()
  return w
}
async function enregistrer(w) {
  await w.find('form').trigger('submit')
  await flushPromises()
  return m.updateSeance.mock.calls.at(-1)?.[1]
}

beforeEach(() => {
  Object.values(m).forEach((f) => typeof f === 'function' && f.mockReset())
  m.role.valeur = 'admin'
  m.eligibles.mockResolvedValue(LISTE)
  m.createSeance.mockResolvedValue({ id: 900 })
  m.updateSeance.mockResolvedValue({ id: 77 })
  m.fetchTeacherMatieres.mockResolvedValue(CATALOGUE)
})

describe('#871 — Nouvelle séance, la gestion choisit', () => {
  it.each([['admin'], ['coordinateur']])('%s : la liste du couple, lue au serveur, préremplie par le proposé', async (role) => {
    m.role.valeur = role
    const w = await creation()
    await couple(w)
    expect(m.eligibles).toHaveBeenCalledWith({ classeId: 11, matiereId: 5 })
    expect(champ(w).text()).toContain('Enseignant responsable')
    expect(options(w)).toEqual(['Awa Koné', 'Paul Yao (invitation en attente)', AUCUN])
    expect(choisi(w)).toBe('Awa Koné')
    expect(champ(w).text()).toContain('Proposé : Awa Koné')
  })

  it('le choix part : le proposé gardé, un autre éligible, ou « Aucun (la gestion) » (null)', async () => {
    const w = await creation()
    await couple(w)
    expect(await creer(w)).toMatchObject({ classe_id: 11, matiere_id: 5, responsable_id: 40 })
    const v = await creation()
    await couple(v)
    await choisir(v, 'Paul Yao (invitation en attente)')
    expect(champ(v).text()).toContain('invitation est en attente')
    expect((await creer(v)).responsable_id).toBe(41)
    const u = await creation()
    await couple(u)
    await choisir(u, AUCUN)
    expect(champ(u).text()).toContain('la séance restera à la gestion')
    const charge = await creer(u)
    expect(Object.hasOwn(charge, 'responsable_id')).toBe(true)
    expect(charge.responsable_id).toBeNull()
  })

  it('sans proposé, « Aucun (la gestion) » est prérempli', async () => {
    m.eligibles.mockResolvedValue({ eligibles: [PAUL], proposeId: null })
    const w = await creation()
    await couple(w)
    expect(choisi(w)).toBe(AUCUN)
  })

  it('la liste est relue quand la classe ou la matière change, et le proposé du nouveau couple reprérempli', async () => {
    m.eligibles.mockResolvedValueOnce(LISTE).mockResolvedValueOnce({ eligibles: [AWA, PAUL], proposeId: 41 })
    const w = await creation()
    await couple(w)
    await choisir(w, AUCUN)
    await couple(w, '11', '6')
    expect(m.eligibles).toHaveBeenLastCalledWith({ classeId: 11, matiereId: 6 })
    expect(choisi(w)).toBe('Paul Yao (invitation en attente)')
  })

  it('une réponse tardive remplit SON couple, jamais celui choisi depuis', async () => {
    let rendre
    m.eligibles.mockImplementationOnce(() => new Promise((r) => { rendre = r }))
    m.eligibles.mockResolvedValueOnce({ eligibles: [PAUL], proposeId: 41 })
    const w = await creation()
    await couple(w)
    await couple(w, '11', '6')
    rendre(LISTE)
    await flushPromises()
    expect(options(w)).toEqual(['Paul Yao (invitation en attente)', AUCUN])
  })

  it('aucun éligible : rien à choisir, la séance restera à la gestion, et null part', async () => {
    m.eligibles.mockResolvedValue({ eligibles: [], proposeId: null })
    const w = await creation()
    await couple(w)
    expect(select(w).exists()).toBe(false)
    expect(champ(w).text()).toContain('Aucun enseignant désigné pour cette matière dans cette classe')
    expect((await creer(w)).responsable_id).toBeNull()
  })

  it('une liste illisible : rien d’inventé, le serveur retiendra le proposé (aucun responsable_id)', async () => {
    m.eligibles.mockRejectedValue(refus(403, 'seance_managed_by_klassci'))
    const w = await creation()
    await couple(w)
    expect(select(w).exists()).toBe(false)
    expect(champ(w).text()).toContain('n’a pas pu être lue')
    expect(Object.hasOwn(await creer(w), 'responsable_id')).toBe(false)
  })

  it('« Sans classe » : aucune lecture, rien n’est choisi, aucun responsable_id', async () => {
    const w = await creation()
    await couple(w, 'sans-classe', '5')
    expect(m.eligibles).not.toHaveBeenCalled()
    expect(champ(w).text()).toContain('Sans classe, aucun enseignant n’est désigné')
    expect(Object.hasOwn(await creer(w), 'responsable_id')).toBe(false)
  })

  it('422 responsable_non_eligible : dit lisiblement sous le champ et en tête, et la liste relue', async () => {
    m.createSeance.mockRejectedValue(refus(422, 'responsable_non_eligible'))
    const w = await creation()
    await couple(w)
    await creer(w)
    const sous = champ(w).find('.field-error')
    expect(sous.exists()).toBe(true)
    expect(sous.text()).not.toMatch(CODE_BRUT)
    expect(w.find('.form-error').text()).toContain(messageForReason('responsable_non_eligible'))
    expect(w.text()).not.toContain('Texte du serveur')
    expect(w.text()).not.toContain('responsable_non_eligible')
    expect(m.eligibles).toHaveBeenCalledTimes(2)
  })
})

describe('#871 — un enseignant crée sa séance : il en reste responsable, sans ce champ', () => {
  it('aucun champ, aucune lecture, aucun responsable_id', async () => {
    m.role.valeur = 'enseignant'
    const w = await creation()
    await couple(w)
    expect(champ(w).exists()).toBe(false)
    expect(m.eligibles).not.toHaveBeenCalled()
    expect(Object.hasOwn(await creer(w), 'responsable_id')).toBe(false)
  })

  it('ni à la modification', async () => {
    m.role.valeur = 'enseignant'
    const w = await modification()
    expect(champ(w).exists()).toBe(false)
    expect(m.eligibles).not.toHaveBeenCalled()
    expect(Object.hasOwn(await enregistrer(w), 'responsable_id')).toBe(false)
  })
})

describe('#871 — Modifier, la gestion change le responsable', () => {
  it('prérempli par l’actuel ; inchangé, rien ne part', async () => {
    const w = await modification()
    expect(m.eligibles).toHaveBeenCalledWith({ classeId: 11, matiereId: 5 })
    expect(options(w)).toEqual(['Awa Koné', 'Paul Yao (invitation en attente)', AUCUN])
    expect(choisi(w)).toBe('Awa Koné')
    expect(Object.hasOwn(await enregistrer(w), 'responsable_id')).toBe(false)
  })

  it('un autre éligible, ou « Aucun (la gestion) » : le choix part', async () => {
    const w = await modification()
    await choisir(w, 'Paul Yao (invitation en attente)')
    expect((await enregistrer(w)).responsable_id).toBe(41)
    const v = await modification()
    await choisir(v, AUCUN)
    const charge = await enregistrer(v)
    expect(Object.hasOwn(charge, 'responsable_id')).toBe(true)
    expect(charge.responsable_id).toBeNull()
  })

  it('un actuel qui n’est pas éligible est dit « (actuel) » et gardé tel quel ; un éligible peut le remplacer', async () => {
    const seance = { ...SEANCE, enseignant: { id: 99, nom: 'Admin E2E', prenom: '', activation_en_attente: null } }
    const w = await modification(seance)
    expect(options(w)).toEqual(['Admin E2E (actuel)', 'Awa Koné', 'Paul Yao (invitation en attente)', AUCUN])
    expect(choisi(w)).toBe('Admin E2E (actuel)')
    expect(Object.hasOwn(await enregistrer(w), 'responsable_id')).toBe(false)
    const v = await modification(seance)
    await choisir(v, 'Awa Koné')
    expect((await enregistrer(v)).responsable_id).toBe(40)
  })

  it('la classe changée relit la liste pour la classe FINALE', async () => {
    const w = await modification()
    await w.find('select[name="classe"]').setValue('12')
    await flushPromises()
    expect(m.eligibles).toHaveBeenLastCalledWith({ classeId: 12, matiereId: 5 })
  })

  it('409 : le nouveau responsable est pris à ce créneau, dit lisiblement (« même enseignant »)', async () => {
    m.updateSeance.mockRejectedValue(refus(409, 'seance_schedule_conflict', {
      conflicts: [{ id: 5, titre: 'Autre séance', date_seance: '2027-01-05T10:00:00+00:00', fin_effective: '2027-01-05T12:00:00+00:00', motifs: ['teacher'] }],
    }))
    const w = await modification()
    await choisir(w, 'Paul Yao (invitation en attente)')
    await enregistrer(w)
    expect(w.find('.form-error').text()).toContain(messageForReason('seance_schedule_conflict'))
    expect(w.find('.seance-conflits').text()).toContain('(même enseignant)')
    expect(w.text()).not.toMatch(/seance_schedule_conflict|Texte du serveur/)
  })
})

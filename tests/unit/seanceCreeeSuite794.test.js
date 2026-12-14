/**
 * #794 (remarque n° 11 du test du 12/12) — après « Créer la séance », la suite s'enchaîne dans la même fenêtre.
 *
 * Avant : la modale se fermait, et l'enseignant devait retrouver la carte, « Activer la visio », puis « Démarrer
 * maintenant ». Attendu (ARRÊT 1 validé) : une étape « Séance créée » qui nomme la séance (R3), une case « Activer la
 * visio maintenant » cochée, « Démarrer la visio » (activer, démarrer, entrer, en un clic) si le rôle anime la visio
 * et si l'heure le permet, sinon une phrase qui dit quand ou qui ; « Terminer » revient à la liste. Un refus se lit
 * sous le bouton (R2) et la fenêtre reste ouverte.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const m = vi.hoisted(() => ({
  createSeance: vi.fn(), fetchTeacherMatieres: vi.fn(),
  activateVisio: vi.fn(), toggleVisio: vi.fn(), startVisio: vi.fn(), joinVisio: vi.fn(),
  auth: { user: { role: 'enseignant', name: 'Awa Koné' }, currentUser: { role: 'enseignant', name: 'Awa Koné' } },
}))
vi.mock('@/services/lmsSeances', () => ({ lmsSeancesService: { createSeance: (...a) => m.createSeance(...a) } }))
vi.mock('@/services/teacherReferentials', () => ({ fetchTeacherMatieres: (...a) => m.fetchTeacherMatieres(...a) }))
vi.mock('@/services/cache', () => ({ clearCache: vi.fn(), clearCacheByPrefix: vi.fn() }))
vi.mock('@/services/lms', () => ({
  default: {
    activateVisio: (...a) => m.activateVisio(...a),
    toggleVisio: (...a) => m.toggleVisio(...a),
    startVisio: (...a) => m.startVisio(...a),
  },
}))
vi.mock('@/stores/visio', () => ({ useVisioStore: () => ({ joinVisio: (...a) => m.joinVisio(...a) }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => m.auth }))

import SeanceCreateAction from '@/components/seances/SeanceCreateAction.vue'

const LOCAL = [{ id: 5, nom: 'Maths', source: 'lms_local', classes: [{ id: 11, nom: '6e A' }] }]
// L'heure de l'écran : le 14/12/2026 à 09:00 (heure locale).
const MAINTENANT = new Date(2026, 11, 14, 9, 0)
const DANS_LA_FENETRE = { id: 42, titre: 'Révision', date_seance: new Date(2026, 11, 14, 9, 10).toISOString() }
const TROP_TOT = { id: 43, titre: 'Révision', date_seance: new Date(2026, 11, 14, 11, 0).toISOString() }

const jouerLeRole = (role) => {
  m.auth.user = { role, name: 'Awa Koné' }
  m.auth.currentUser = m.auth.user
}

const monter = () => mount(SeanceCreateAction, {
  props: { matieres: LOCAL },
  attachTo: document.body,
  global: { stubs: { teleport: true } },
})

async function creer(seance = DANS_LA_FENETRE) {
  m.createSeance.mockResolvedValue(seance)
  const w = monter()
  await flushPromises()
  await w.find('button.btn-create').trigger('click')
  await w.find('select[name="matiere"]').setValue('5')
  await w.find('select[name="classe"]').setValue('11')
  await w.find('input[name="titre"]').setValue('Révision')
  await w.find('input[name="debut"]').setValue('2026-12-14T09:10')
  await w.find('form').trigger('submit')
  await flushPromises()
  return w
}

const suite = (w) => w.find('[data-test="seance-creee-suite"]')
const boutonDemarrer = (w) => w.find('[data-test="suite-demarrer"]')
const boutonTerminer = (w) => w.find('[data-test="suite-terminer"]')
const caseActiver = (w) => w.find('input[name="activer-visio"]')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(MAINTENANT)
  for (const k of ['createSeance', 'fetchTeacherMatieres', 'activateVisio', 'toggleVisio', 'startVisio', 'joinVisio']) m[k].mockReset()
  m.activateVisio.mockResolvedValue({ success: true, data: { visio_status: 'programmee' } })
  m.toggleVisio.mockResolvedValue({ success: true, data: { visio_status: 'programmee' } })
  m.startVisio.mockResolvedValue({ success: true, data: { visio_room_id: 'lms_abc' } })
  m.joinVisio.mockResolvedValue(undefined)
  jouerLeRole('enseignant')
})

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('#794 — l’étape « Séance créée »', () => {
  it('la fenêtre reste ouverte, le formulaire laisse place à la suite, qui nomme la séance et reçoit le focus (R3)', async () => {
    const w = await creer()
    expect(w.find('form.seance-create-form').exists()).toBe(false)
    expect(suite(w).exists()).toBe(true)
    const statut = w.find('[data-test="suite-statut"]')
    expect(statut.attributes('role')).toBe('status')
    expect(statut.text()).toBe('Séance « Révision » créée pour le lundi 14 décembre 2026 à 09:10.')
    expect(document.activeElement).toBe(statut.element)
    // La liste n'est rechargée qu'au retour : rien n'est émis tant que la suite est ouverte.
    expect(w.emitted('created')).toBeUndefined()
  })

  it('« Activer la visio maintenant » est cochée par défaut', async () => {
    const w = await creer()
    expect(caseActiver(w).element.checked).toBe(true)
  })

  it('le dialogue ne renvoie plus vers la carte pour activer la visio', async () => {
    m.createSeance.mockResolvedValue(DANS_LA_FENETRE)
    const w = monter()
    await flushPromises()
    await w.find('button.btn-create').trigger('click')
    expect(w.text()).not.toContain('depuis la carte de la séance')
  })
})

describe('#794 — « Terminer »', () => {
  it('enseignant : active la visio (activate-visio), puis revient à la liste avec la séance', async () => {
    const w = await creer()
    await boutonTerminer(w).trigger('click')
    await flushPromises()
    expect(m.activateVisio).toHaveBeenCalledTimes(1)
    expect(m.activateVisio).toHaveBeenCalledWith(42)
    expect(m.toggleVisio).not.toHaveBeenCalled()
    expect(w.emitted('created')?.[0]).toEqual([DANS_LA_FENETRE])
    expect(suite(w).exists()).toBe(false)
  })

  it('coordinateur : active la visio par toggle-visio, comme son écran', async () => {
    jouerLeRole('coordinateur')
    const w = await creer()
    await boutonTerminer(w).trigger('click')
    await flushPromises()
    expect(m.toggleVisio).toHaveBeenCalledWith(42, true, 'jitsi')
    expect(m.activateVisio).not.toHaveBeenCalled()
    expect(w.emitted('created')?.[0]).toEqual([DANS_LA_FENETRE])
  })

  it('admin : active la visio par toggle-visio', async () => {
    jouerLeRole('admin')
    const w = await creer()
    await boutonTerminer(w).trigger('click')
    await flushPromises()
    expect(m.toggleVisio).toHaveBeenCalledWith(42, true, 'jitsi')
    expect(m.activateVisio).not.toHaveBeenCalled()
  })

  it('case décochée : aucune activation, retour à la liste', async () => {
    const w = await creer()
    await caseActiver(w).setValue(false)
    await boutonTerminer(w).trigger('click')
    await flushPromises()
    expect(m.activateVisio).not.toHaveBeenCalled()
    expect(m.toggleVisio).not.toHaveBeenCalled()
    expect(w.emitted('created')?.[0]).toEqual([DANS_LA_FENETRE])
  })

  it('une activation refusée se lit sous le bouton (R2) ; la fenêtre reste, et la fermer revient à la liste', async () => {
    m.activateVisio.mockResolvedValue({ success: false, reason: 'seance_past' })
    const w = await creer()
    await boutonTerminer(w).trigger('click')
    await flushPromises()
    const erreur = w.find('[data-test="suite-erreur"]')
    expect(erreur.attributes('role')).toBe('alert')
    expect(erreur.text()).toBe('Cette séance est passée : elle est verrouillée (ni modification, ni visio).')
    expect(suite(w).exists()).toBe(true)
    expect(w.emitted('created')).toBeUndefined()
    // La séance existe : fermer la fenêtre, même sur un refus, recharge la liste.
    await w.find('button.modal-close-btn').trigger('click')
    await flushPromises()
    expect(w.emitted('created')?.[0]).toEqual([DANS_LA_FENETRE])
  })

  it('fermer la fenêtre à l’étape « Séance créée » revient à la liste, sans activer', async () => {
    const w = await creer()
    await w.find('button.modal-close-btn').trigger('click')
    await flushPromises()
    expect(m.activateVisio).not.toHaveBeenCalled()
    expect(w.emitted('created')?.[0]).toEqual([DANS_LA_FENETRE])
  })
})

describe('#794 — « Démarrer la visio », en un clic', () => {
  it('enseignant, dans la fenêtre : active, démarre, puis entre dans la salle ; la fenêtre se ferme', async () => {
    const ordre = []
    m.activateVisio.mockImplementation(async () => { ordre.push('activer'); return { success: true } })
    m.startVisio.mockImplementation(async () => { ordre.push('demarrer'); return { success: true, data: { visio_room_id: 'lms_abc' } } })
    m.joinVisio.mockImplementation(async () => { ordre.push('entrer') })
    const w = await creer()
    expect(boutonDemarrer(w).text()).toContain('Démarrer la visio')
    await boutonDemarrer(w).trigger('click')
    await flushPromises()
    expect(ordre).toEqual(['activer', 'demarrer', 'entrer'])
    expect(m.startVisio).toHaveBeenCalledWith(42)
    expect(m.joinVisio).toHaveBeenCalledWith(42, expect.objectContaining({ displayName: 'Awa Koné' }))
    expect(w.emitted('created')?.[0]).toEqual([DANS_LA_FENETRE])
    expect(suite(w).exists()).toBe(false)
  })

  it('coordinateur : le bouton est offert (il anime la visio), et active par toggle-visio', async () => {
    jouerLeRole('coordinateur')
    const w = await creer()
    await boutonDemarrer(w).trigger('click')
    await flushPromises()
    expect(m.toggleVisio).toHaveBeenCalledWith(42, true, 'jitsi')
    expect(m.startVisio).toHaveBeenCalledWith(42)
    expect(m.joinVisio).toHaveBeenCalledTimes(1)
  })

  it('plus de 15 min avant le début : pas de bouton, la phrase dit à partir de quelle heure', async () => {
    const w = await creer(TROP_TOT)
    expect(boutonDemarrer(w).exists()).toBe(false)
    expect(w.find('[data-test="suite-mention"]').text()).toBe('La visio pourra démarrer à partir de 10:45.')
  })

  it('admin (sans visio.animer) : pas de bouton, la phrase dit qui démarre', async () => {
    jouerLeRole('admin')
    const w = await creer()
    expect(boutonDemarrer(w).exists()).toBe(false)
    expect(w.find('[data-test="suite-mention"]').text()).toBe('La visio sera démarrée par l’enseignant.')
  })

  it('case décochée : pas de démarrage possible sans visio', async () => {
    const w = await creer()
    await caseActiver(w).setValue(false)
    expect(boutonDemarrer(w).exists()).toBe(false)
  })

  it('un démarrage refusé se lit sous le bouton (R2), sans entrer dans la salle ; la fenêtre reste', async () => {
    m.startVisio.mockResolvedValue({ success: false, reason: 'seance_past' })
    const w = await creer()
    await boutonDemarrer(w).trigger('click')
    await flushPromises()
    expect(m.joinVisio).not.toHaveBeenCalled()
    expect(w.find('[data-test="suite-erreur"]').text()).toBe('Cette séance est passée : elle est verrouillée (ni modification, ni visio).')
    expect(suite(w).exists()).toBe(true)
  })

  it('une panne réseau au démarrage se dit sous le bouton, jamais en silence', async () => {
    m.startVisio.mockRejectedValue(new Error('Network Error'))
    const w = await creer()
    await boutonDemarrer(w).trigger('click')
    await flushPromises()
    expect(m.joinVisio).not.toHaveBeenCalled()
    expect(w.find('[data-test="suite-erreur"]').text()).not.toBe('')
    expect(suite(w).exists()).toBe(true)
  })

  it('double clic : une seule activation, un seul démarrage', async () => {
    let liberer
    m.activateVisio.mockImplementation(() => new Promise((r) => { liberer = () => r({ success: true }) }))
    const w = await creer()
    await boutonDemarrer(w).trigger('click')
    await boutonDemarrer(w).trigger('click')
    liberer()
    await flushPromises()
    expect(m.activateVisio).toHaveBeenCalledTimes(1)
    expect(m.startVisio).toHaveBeenCalledTimes(1)
  })
})

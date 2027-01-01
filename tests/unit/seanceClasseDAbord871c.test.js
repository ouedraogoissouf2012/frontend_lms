/**
 * #871-c (recette du 22/12, SEA06) — Nouvelle séance commence par la classe ; « Sans classe » n'est qu'un choix
 * explicite.
 *
 * - La classe est le premier champ, actif dès l'ouverture. Elle se choisit parmi les classes de TOUTES les matières
 *   du catalogue local, chacune une fois, rangées par nom.
 * - Une classe choisie ne laisse que les matières de son programme : le couple vient toujours de la même carte. Une
 *   matière qui n'y est pas est retirée.
 * - Par défaut, « Choisir une classe » : rien n'est choisi. Créer sans choix est refusé, et le refus est dit sous la
 *   classe. « Sans classe (aucun élève ne la verra) » se choisit, et la séance part alors sans classe.
 * - « Enseignant responsable » suit : la consigne tant que la classe ou la matière manque, « Sans classe » seulement
 *   s'il est choisi ; #871 (lms_backend#1941, point 3) : les éligibles du COUPLE sont lus dès qu'il est complet.
 */
import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({ createSeance: vi.fn(), eligibles: vi.fn() }))
vi.mock('@/services/lmsSeances', () => ({
  lmsSeancesService: { createSeance: (...a) => m.createSeance(...a), getResponsablesEligibles: (...a) => m.eligibles(...a) },
}))
vi.mock('@/services/cache', () => ({ clearCache: vi.fn(), clearCacheByPrefix: vi.fn() }))
vi.mock('@/services/api', () => ({ auth: { getUser: () => ({ id: 1, role: 'admin' }) } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { role: 'admin' } }) }))
vi.mock('@/stores/visio', () => ({ useVisioStore: () => ({ joinVisio: vi.fn() }) }))

import SeanceCreateAction from '@/components/seances/SeanceCreateAction.vue'
import { useSeanceCreate } from '@/composables/useSeanceCreate'
import { SANS_CLASSE } from '@/utils/seanceForm'

// 6e A enseigne les Mathématiques et le Français ; 5e B les Mathématiques et la SVT ; la Musique n'a pas de classe.
const CATALOGUE = [
  { id: 5, nom: 'Mathématiques', source: 'lms_local', classes: [{ id: 11, nom: '6e A' }, { id: 12, nom: '5e B' }] },
  { id: 6, nom: 'Français', source: 'lms_local', classes: [{ id: 11, nom: '6e A' }] },
  { id: 7, nom: 'SVT', source: 'lms_local', classes: [{ id: 12, nom: '5e B' }] },
  { id: 8, nom: 'Musique', source: 'lms_local', classes: [] },
]
// #871 : les éligibles du couple 6e A + Mathématiques, et le proposé (GET /lms/seances/responsables-eligibles).
const ELIGIBLES = { eligibles: [{ id: 40, nom: 'Awa Koné', activation_en_attente: false }], proposeId: 40 }
const REFUS_CLASSE = 'Choisissez une classe, ou « Sans classe ».'
const CONSIGNE = 'Choisissez la classe et la matière.'
const SANS_CLASSE_DIT = 'Sans classe, aucun enseignant n’est désigné : la séance restera à la gestion.'

async function ouvrir() {
  const w = mount(SeanceCreateAction, { props: { matieres: CATALOGUE }, global: { stubs: { teleport: true } } })
  await flushPromises()
  await w.find('button.btn-create').trigger('click')
  return w
}
const classe = (w) => w.find('select[name="classe"]')
const matiere = (w) => w.find('select[name="matiere"]')
const valeursDe = (select) => select.findAll('option').map((o) => o.element.value).filter((v) => /^\d+$/.test(v)).map(Number)
const responsable = (w) => w.find('[data-test="responsable-prevu"]').text()
async function remplirLeReste(w) {
  await w.find('input[name="titre"]').setValue('Révision')
  await w.find('input[name="debut"]').setValue('2026-12-28T10:00')
}

beforeEach(() => {
  m.createSeance.mockReset()
  m.eligibles.mockReset()
  m.eligibles.mockResolvedValue(ELIGIBLES)
})

describe('SEA06 — la classe d’abord', () => {
  it('la classe est le premier champ, active dès l’ouverture, et rien n’est choisi', async () => {
    const w = await ouvrir()
    const libelles = w.findAll('.form-champ .form-label').map((l) => l.text())
    expect(libelles.slice(0, 2)).toEqual(['Classe', 'Matière'])
    expect(classe(w).attributes('disabled')).toBeUndefined()
    const choisie = classe(w).element.selectedOptions[0]
    expect(choisie.text).toBe('Choisir une classe')
    expect(choisie.disabled).toBe(true)
  })

  it('les classes de toutes les matières, chacune une fois, rangées par nom, après le choix explicite « Sans classe »', async () => {
    const w = await ouvrir()
    const textes = classe(w).findAll('option').map((o) => o.text())
    expect(textes).toEqual(['Choisir une classe', 'Sans classe (aucun élève ne la verra)', '5e B', '6e A'])
    expect(valeursDe(classe(w))).toEqual([12, 11])
  })

  it('une classe choisie ne laisse que les matières de son programme', async () => {
    const w = await ouvrir()
    await classe(w).setValue('12')
    expect(valeursDe(matiere(w))).toEqual([5, 7])
    await classe(w).setValue('11')
    expect(valeursDe(matiere(w))).toEqual([5, 6])
  })

  it('changer de classe retire une matière qui n’est pas à son programme', async () => {
    const w = await ouvrir()
    await classe(w).setValue('11')
    await matiere(w).setValue('6')
    await classe(w).setValue('12')
    await flushPromises()
    expect(matiere(w).element.selectedOptions[0].text).toBe('Choisir une matière')
  })
})

describe('SEA06 — « Sans classe » n’est qu’un choix explicite', () => {
  it('créer sans choisir de classe est refusé, dit sous la classe, et rien ne part', async () => {
    const w = await ouvrir()
    await matiere(w).setValue('5')
    await remplirLeReste(w)
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(classe(w).element.parentElement.querySelector('.field-error')?.textContent).toBe(REFUS_CLASSE)
    expect(m.createSeance).not.toHaveBeenCalled()
  })

  it('« Sans classe » choisi : toutes les matières, et la séance part sans classe', async () => {
    m.createSeance.mockResolvedValue({ id: 90, titre: 'Révision' })
    const w = await ouvrir()
    await classe(w).setValue('sans-classe')
    expect(valeursDe(matiere(w))).toEqual([5, 6, 7, 8])
    await matiere(w).setValue('8')
    await remplirLeReste(w)
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(m.createSeance).toHaveBeenCalledTimes(1)
    const charge = m.createSeance.mock.calls[0][0]
    expect(charge).toMatchObject({ matiere_id: 8, matiere_nom: 'Musique' })
    expect(charge).not.toHaveProperty('classe_id')
    expect(charge).not.toHaveProperty('classe_nom')
  })

  it('une classe choisie : la charge porte la classe et la matière de la même carte', async () => {
    m.createSeance.mockResolvedValue({ id: 91, titre: 'Révision' })
    const w = await ouvrir()
    await classe(w).setValue('11')
    await matiere(w).setValue('6')
    await remplirLeReste(w)
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(m.createSeance.mock.calls[0][0]).toMatchObject({ classe_id: 11, classe_nom: '6e A', matiere_id: 6, matiere_nom: 'Français' })
  })

  it('la valeur du choix « Sans classe » est stable (le parcours E2E la choisit)', () => {
    expect(SANS_CLASSE).toBe('sans-classe')
  })
})

describe('SEA06 — le composable ne laisse jamais partir un couple d’une autre carte', () => {
  it('une classe hors du programme de la matière, posée d’un coup : aucun envoi, la matière est à choisir', async () => {
    const c = useSeanceCreate({ matieres: ref(CATALOGUE) })
    Object.assign(c.form, { matiereId: 6, classeId: 12, titre: 'Révision', debut: '2026-12-28T10:00' })
    expect(await c.creer()).toBeNull()
    expect(m.createSeance).not.toHaveBeenCalled()
    expect(Object.keys(c.erreurs.value)).toEqual(['matiere'])
  })

  it('aucune classe choisie : le refus porte sur la classe', async () => {
    const c = useSeanceCreate({ matieres: ref(CATALOGUE) })
    Object.assign(c.form, { matiereId: 5, titre: 'Révision', debut: '2026-12-28T10:00' })
    expect(await c.creer()).toBeNull()
    expect(c.erreurs.value).toEqual({ classe: REFUS_CLASSE })
  })
})

describe('SEA06 — « Enseignant responsable » suit la classe d’abord', () => {
  it('la consigne tant que la classe manque, même la matière choisie ; aucune lecture', async () => {
    const w = await ouvrir()
    expect(responsable(w)).toContain(CONSIGNE)
    await matiere(w).setValue('5')
    await flushPromises()
    expect(responsable(w)).toContain(CONSIGNE)
    expect(responsable(w)).not.toContain('Sans classe')
    expect(m.eligibles).not.toHaveBeenCalled()
  })

  it('« Sans classe » choisi : dit tel quel, sans lecture', async () => {
    const w = await ouvrir()
    await classe(w).setValue('sans-classe')
    await flushPromises()
    expect(responsable(w)).toContain(SANS_CLASSE_DIT)
    expect(m.eligibles).not.toHaveBeenCalled()
  })

  it('les éligibles sont lus dès le couple complet ; le proposé paraît avec la matière', async () => {
    const w = await ouvrir()
    await classe(w).setValue('11')
    await flushPromises()
    expect(m.eligibles).not.toHaveBeenCalled()
    expect(responsable(w)).toContain(CONSIGNE)
    await matiere(w).setValue('5')
    await flushPromises()
    expect(m.eligibles).toHaveBeenCalledWith({ classeId: 11, matiereId: 5 })
    expect(responsable(w)).toContain('Awa Koné')
  })
})

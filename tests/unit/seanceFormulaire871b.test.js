/**
 * #871-b (recette du 22/12) — le formulaire d'une séance dit sa fin et son responsable.
 *
 * - SEA07 : « Fin prévue à 12 h (durée 2 h) », lue des champs, au lieu de l'opération « début + 2 h ». Sans fin
 *   saisie, la durée retenue est celle du serveur (`SeanceCalendarProjection::DUREE_SUPPOSEE_HEURES`, 2 h).
 * - SEA01 : « Enseignant responsable » n'est plus un texte lu dans la fiche de la classe : depuis lms_backend#1941
 *   (point 3), la gestion le CHOISIT parmi les éligibles du couple (tests/unit/responsableChoisi871.test.js).
 */
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({ createSeance: vi.fn(), updateSeance: vi.fn(), eligibles: vi.fn(), role: { valeur: 'admin' } }))
vi.mock('@/services/lmsSeances', () => ({
  lmsSeancesService: {
    createSeance: (...a) => m.createSeance(...a), updateSeance: (...a) => m.updateSeance(...a),
    getResponsablesEligibles: (...a) => m.eligibles(...a),
  },
}))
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
const monterCreation = () => mount(SeanceCreateAction, { props: { matieres: CATALOGUE }, global: { stubs: { teleport: true } } })
async function ouvrir(w) {
  await flushPromises()
  await w.find('button.btn-create').trigger('click')
}
const finPrevue = (w) => w.find('[data-test="fin-prevue"]')

beforeEach(() => {
  Object.values(m).forEach((f) => typeof f === 'function' && f.mockReset())
  m.role.valeur = 'admin'
  m.eligibles.mockResolvedValue({ eligibles: [], proposeId: null })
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

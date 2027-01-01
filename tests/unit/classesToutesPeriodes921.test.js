/**
 * #921-a (décision du user du 25/12, corps de #921) — « Classes » ne se règle plus par défaut sur la période en cours :
 * le filtre « Période de formation » vaut « Toutes les périodes » au chargement, et une classe SANS période paraît sans
 * manipulation. Le choix d'une période reste possible. L'écran « Séances » garde son défaut (la période en cours, #707).
 *
 * L'écran est monté tel quel ; seuls la source des classes (`useAdminClasses`) et la lecture des périodes
 * (`trainingSessionsService.list`) sont doublées. Le filtre de période est le VRAI (`useFiltreDePeriode`).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive, ref } from 'vue'

const EN_COURS = { id: 4, libelle: 'Année 2026-2027', status: 'publiee', en_cours: true }
const ANCIENNE = { id: 3, libelle: 'Année 2025-2026', status: 'publiee', en_cours: false }
const DE_LA_PERIODE = { id: 1, libelle: 'Classe de la période', is_active: true, periode: { id: 4, libelle: 'Année 2026-2027' } }
const SANS_PERIODE = { id: 2, libelle: 'Classe sans période', is_active: true, periode: null }

const { list } = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@/services/trainingSessions', () => ({ trainingSessionsService: { list } }))

const etat = vi.hoisted(() => ({ classes: null }))
// #867-a : l'écran lit si l'école crée ses classes ici ; une école non autonome n'a ni bouton ni fenêtre.
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ peutInscrireLocalement: false }) }))
vi.mock('@/composables/useAdminClasses', () => ({
  useAdminClasses: () => ({
    filieres: ref([]), niveaux: ref([]), loading: ref(false), error: ref(null), canRetry: ref(false),
    filters: reactive({ filiere_id: '', niveau_id: '', statut: '' }),
    classes: etat.classes, filteredClasses: etat.classes, stats: ref({ total: etat.classes.value.length, totalEtudiants: 0, totalMatieres: 0, actives: 0 }),
    loadClasses: vi.fn(), refreshInBackground: vi.fn(), applyFilters: vi.fn(), resetFilters: vi.fn(), viewClasseDetails: vi.fn(),
  }),
}))

const { default: AdminClasses } = await import('@/views/admin/AdminClasses.vue')
const { useFiltreDePeriode, TOUTES } = await import('@/composables/useFiltreDePeriode')

const page = (data) => ({ success: true, data, meta: { current_page: 1, last_page: 1 } })
const noms = (w) => w.findAll('.class-name').map((n) => n.text())

async function monter() {
  const w = mount(AdminClasses, {
    global: { stubs: { DashboardLayout: { template: '<div><slot /></div>' }, ClassesStatsCards: true, ClassesFilters: true } },
  })
  await flushPromises()
  return w
}

beforeEach(() => {
  list.mockReset()
  list.mockResolvedValue(page([ANCIENNE, EN_COURS]))
  etat.classes = ref([DE_LA_PERIODE, SANS_PERIODE])
})

describe('#921-a — « Classes » montre toutes les périodes par défaut', () => {
  it('au chargement, « Toutes les périodes » est choisi, même avec une période en cours', async () => {
    const w = await monter()
    const choix = w.find('select.filtre-periode-choix')
    expect(choix.exists()).toBe(true)
    expect(choix.element.value).toBe(TOUTES)
    expect(choix.find('option:checked').text()).toBe('Toutes les périodes')
  })

  it('la classe sans période paraît sans manipulation, à côté de celle de la période en cours', async () => {
    expect(noms(await monter())).toEqual(['Classe de la période', 'Classe sans période'])
  })

  it('choisir la période en cours reste possible : seule sa classe reste ; « Toutes » rend la classe sans période', async () => {
    const w = await monter()
    const choix = w.find('select.filtre-periode-choix')
    await choix.setValue(String(EN_COURS.id))
    expect(noms(w)).toEqual(['Classe de la période'])
    await choix.setValue(TOUTES)
    expect(noms(w)).toEqual(['Classe de la période', 'Classe sans période'])
  })

  it('choisir une période sans classe dit « Aucune classe ne correspond à ces filtres. » (#867-a)', async () => {
    const w = await monter()
    await w.find('select.filtre-periode-choix').setValue(String(ANCIENNE.id))
    expect(noms(w)).toEqual([])
    expect(w.find('.empty-message').text()).toBe('Aucune classe ne correspond à ces filtres.')
  })
})

describe('#921-a — « Séances » garde son défaut (#707)', () => {
  it('le filtre par défaut du composable reste la période en cours', async () => {
    const f = useFiltreDePeriode()
    await f.charger()
    expect(f.choix.value).toBe(EN_COURS.id)
  })

  it('l’écran « Séances » appelle le filtre sans option : son défaut ne change pas', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/views/admin/AdminSeances.vue'), 'utf-8')
    expect(source).toMatch(/useFiltreDePeriode\(\)/)
  })
})

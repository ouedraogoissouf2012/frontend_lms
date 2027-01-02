/**
 * #867-a (recette du 22/12 : UX01, CL01, CL12, CL05) — créer une classe SANS quitter la liste.
 * - « Classes » (AdminClasses) : « Nouvelle classe » au-dessus de la liste, pour une école AUTONOME seulement (une école
 *   reliée à KLASSCI n'y crée rien) ; trois états distincts : école sans classe (« Créer ma première classe »), aucun
 *   résultat pour ces filtres (« Effacer les filtres », période comprise), erreur de chargement (« Réessayer »).
 * - « Classes et codes d'inscription » (CL12) : le titre, le nombre de classes et « Nouvelle classe », puis les filtres,
 *   puis la liste ; plus aucun formulaire posé avant la liste.
 * - La fenêtre : un dialogue nommé « Nouvelle classe », « Annuler » et « Créer la classe » ; un refus garde la saisie ;
 *   un succès ferme la fenêtre, relit la liste et dit « Classe « … » créée. » avec « Voir la classe ».
 */
import { mount, flushPromises } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let auth
let classesApi
let periode
let codes
const creerClasse = vi.fn()

vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('@/composables/useAdminClasses', () => ({ useAdminClasses: () => classesApi }))
vi.mock('@/composables/useFiltreDePeriode', () => ({ TOUTES: '', useFiltreDePeriode: () => periode }))
vi.mock('@/composables/useEnrolmentCodes', () => ({ useEnrolmentCodes: () => codes }))
vi.mock('@/composables/usePeriodesRecevables', () => ({ usePeriodesRecevables: () => ({ periodes: ref([]), erreur: ref(false), charger: vi.fn() }) }))
vi.mock('@/services/localClasses', () => ({ localClassesService: { creerClasse: (...a) => creerClasse(...a) } }))

import AdminClasses from '@/views/admin/AdminClasses.vue'
import AdminEnrolmentCodes from '@/views/admin/AdminEnrolmentCodes.vue'

const stubs = {
  DashboardLayout: { template: '<div><slot /></div>' },
  ContentLoader: true,
  ClassCard: { props: ['classe'], template: '<article class="class-card">{{ classe.libelle }}</article>' },
  ClassesStatsCards: true,
  ClassesFilters: true,
  FiltreDePeriode: true,
  EnrolmentCodeCard: { props: ['classe'], template: '<article class="code-card">{{ classe.libelle }}</article>' },
  'router-link': { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : JSON.stringify(to)"><slot /></a>' },
}

const montes = []
const monter = (vue) => {
  const w = mount(vue, { attachTo: document.body, global: { stubs } })
  montes.push(w)
  return w
}
afterEach(() => {
  while (montes.length) montes.pop().unmount()
  document.body.innerHTML = ''
})

const classe = (id, libelle = `Classe ${id}`, extra = {}) => ({ id, libelle, is_active: true, ...extra })

function chargerClasses({ liste = [classe(1)], filtrees = liste, error = null } = {}) {
  classesApi = {
    classes: ref(liste), filieres: ref([]), niveaux: ref([]), loading: ref(false), error: ref(error), canRetry: ref(true),
    filters: ref({ filiere_id: '', niveau_id: '', statut: '' }), filteredClasses: ref(filtrees), stats: ref({ total: liste.length }),
    loadClasses: vi.fn(), refreshInBackground: vi.fn(async () => {}), applyFilters: vi.fn(), resetFilters: vi.fn(), viewClasseDetails: vi.fn(),
  }
  periode = { periodes: ref([]), choix: ref(''), charger: vi.fn(), classeRetenue: () => true }
}

// Le nom visible d'un bouton, son icône éventuelle (« 🔄 Réessayer ») mise à part.
const boutons = (w, nom) => w.findAll('button').filter((b) => b.text().replace(/\s+/g, ' ').trim().endsWith(nom))
const avant = (a, b) => Boolean(a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING)

beforeEach(() => {
  creerClasse.mockReset()
  auth = { peutInscrireLocalement: true }
  chargerClasses()
})

describe('#867-a CL01 — « Classes » : « Nouvelle classe » pour une école autonome seulement', () => {
  it('école autonome : « Nouvelle classe » au-dessus de la liste', () => {
    const w = monter(AdminClasses)
    const [bouton] = boutons(w, 'Nouvelle classe')
    expect(bouton).toBeDefined()
    expect(avant(bouton, w.find('.classes-grid'))).toBe(true)
  })

  it('école reliée à KLASSCI : aucun bouton de création, même sans classe', () => {
    auth = { peutInscrireLocalement: false }
    chargerClasses({ liste: [] })
    const w = monter(AdminClasses)
    expect(boutons(w, 'Nouvelle classe')).toHaveLength(0)
    expect(boutons(w, 'Créer ma première classe')).toHaveLength(0)
    expect(w.find('.empty-state').text()).toContain('Aucune classe pour le moment')
  })
})

describe('#867-a CL05 — trois états distincts', () => {
  it('école sans classe : « Aucune classe pour le moment » et « Créer ma première classe »', () => {
    chargerClasses({ liste: [] })
    const w = monter(AdminClasses)
    expect(w.find('.empty-state').text()).toContain('Aucune classe pour le moment')
    expect(boutons(w, 'Créer ma première classe')).toHaveLength(1)
    expect(boutons(w, 'Effacer les filtres')).toHaveLength(0)
  })

  it('aucun résultat pour ces filtres : « Effacer les filtres » efface AUSSI la période', async () => {
    chargerClasses({ liste: [classe(1)], filtrees: [] })
    periode.choix.value = 7
    const w = monter(AdminClasses)
    expect(w.find('.empty-state').text()).toContain('Aucun résultat')
    expect(w.find('.empty-state').text()).not.toContain('Aucune classe pour le moment')
    expect(boutons(w, 'Créer ma première classe')).toHaveLength(0)
    await boutons(w, 'Effacer les filtres')[0].trigger('click')
    expect(classesApi.resetFilters).toHaveBeenCalledTimes(1)
    expect(periode.choix.value).toBe('')
  })

  it('erreur de chargement : « Réessayer » relit, et aucun état vide n’est montré', async () => {
    chargerClasses({ liste: [], error: 'Service indisponible.' })
    const w = monter(AdminClasses)
    expect(w.find('.empty-state').exists()).toBe(false)
    await boutons(w, 'Réessayer')[0].trigger('click')
    expect(classesApi.loadClasses).toHaveBeenCalledTimes(1)
  })
})

describe('#867-a — la fenêtre « Nouvelle classe » sur la liste', () => {
  async function ouvrir(w, nom = 'Nouvelle classe') {
    await boutons(w, nom)[0].trigger('click')
    await flushPromises()
    return w.find('[role="dialog"]')
  }

  it('un dialogue nommé « Nouvelle classe », avec « Annuler » et « Créer la classe » ; la liste reste derrière', async () => {
    const w = monter(AdminClasses)
    expect(w.find('[role="dialog"]').exists()).toBe(false)
    const fenetre = await ouvrir(w)
    const titre = document.getElementById(fenetre.attributes('aria-labelledby'))
    expect(titre?.textContent).toBe('Nouvelle classe')
    expect(fenetre.findAll('button').map((b) => b.text().trim())).toEqual(expect.arrayContaining(['Annuler', 'Créer la classe']))
    expect(w.find('.classes-grid').exists()).toBe(true)
    expect(fenetre.find('h2').exists()).toBe(false)
  })

  it('« Annuler » ferme sans rien envoyer', async () => {
    const w = monter(AdminClasses)
    const fenetre = await ouvrir(w)
    await fenetre.findAll('button').find((b) => b.text().trim() === 'Annuler').trigger('click')
    await flushPromises()
    expect(w.find('[role="dialog"]').exists()).toBe(false)
    expect(creerClasse).not.toHaveBeenCalled()
  })

  it('un refus garde la saisie et la fenêtre ouverte', async () => {
    creerClasse.mockRejectedValue({ response: { status: 403 }, userMessage: 'Action refusée.' })
    const w = monter(AdminClasses)
    const fenetre = await ouvrir(w)
    await fenetre.find('[data-champ="libelle"]').setValue('6e C fictive')
    // #868-a (modification DÉCLARÉE) : la capacité est un choix obligatoire (CL09).
    await fenetre.find('input[type="radio"][value="sans_limite"]').setValue(true)
    await fenetre.find('form').trigger('submit')
    await flushPromises()
    expect(w.find('[role="dialog"]').exists()).toBe(true)
    expect(w.find('[data-champ="libelle"]').element.value).toBe('6e C fictive')
    expect(w.find('[role="dialog"] [role="alert"]').text()).toBe('Action refusée.')
  })

  it('un succès ferme la fenêtre, relit la liste et propose « Voir la classe »', async () => {
    creerClasse.mockResolvedValue({ data: { id: 41, libelle: '6e C fictive' } })
    const w = monter(AdminClasses)
    const fenetre = await ouvrir(w)
    await fenetre.find('[data-champ="libelle"]').setValue('6e C fictive')
    // #868-a (modification DÉCLARÉE) : la capacité est un choix obligatoire (CL09).
    await fenetre.find('input[type="radio"][value="sans_limite"]').setValue(true)
    await fenetre.find('form').trigger('submit')
    await flushPromises()
    expect(creerClasse).toHaveBeenCalledTimes(1)
    expect(w.find('[role="dialog"]').exists()).toBe(false)
    expect(classesApi.refreshInBackground).toHaveBeenCalledTimes(1)
    const annonce = w.find('.classe-creee[role="status"]')
    expect(annonce.text()).toContain('Classe « 6e C fictive » créée.')
    const lien = annonce.find('a')
    expect(lien.text()).toBe('Voir la classe')
    expect(lien.attributes('href')).toContain('41')
  })

  it('« Créer ma première classe » ouvre la même fenêtre', async () => {
    chargerClasses({ liste: [] })
    const w = monter(AdminClasses)
    const fenetre = await ouvrir(w, 'Créer ma première classe')
    expect(fenetre.exists()).toBe(true)
  })
})

describe('#867-a CL12 — « Classes et codes d’inscription » : la liste d’abord', () => {
  const doubler = (extra = {}) => {
    codes = {
      classes: ref([classe(1), classe(2), classe(3)]), loading: ref(false), error: ref(''), notice: ref(''), page: ref(1), lastPage: ref(1),
      total: ref(3), etatVide: ref(null), filtres: reactive({ statut: 'active', places: '' }), filtrer: vi.fn(), effacerFiltres: vi.fn(),
      majLigne: vi.fn(), estOccupee: () => false, load: vi.fn(async () => true), emettre: vi.fn(), retirer: vi.fn(), ...extra,
    }
  }
  beforeEach(() => {
    doubler()
  })

  it('titre, nombre de classes et « Nouvelle classe », puis les filtres, puis la liste ; aucun formulaire au montage', () => {
    const w = monter(AdminEnrolmentCodes)
    const titre = w.find('h1')
    const nombre = w.find('.nombre-de-classes')
    const [bouton] = boutons(w, 'Nouvelle classe')
    const filtres = w.find('.filtres')
    const carte = w.find('.code-card')
    expect(nombre.text()).toBe('3 classes')
    expect(avant(titre, nombre) && avant(nombre, bouton) && avant(bouton, filtres) && avant(filtres, carte)).toBe(true)
    expect(w.find('form').exists()).toBe(false)
  })

  it('école sans classe : « Créer ma première classe »', () => {
    doubler({ classes: ref([]), total: ref(0), etatVide: ref('sans-classe') })
    const w = monter(AdminEnrolmentCodes)
    expect(w.find('.empty-state').text()).toContain('Aucune classe pour le moment')
    expect(boutons(w, 'Créer ma première classe')).toHaveLength(1)
  })

  it('aucun résultat pour ces filtres : « Effacer les filtres »', async () => {
    doubler({ classes: ref([]), total: ref(0), etatVide: ref('aucun-resultat') })
    const w = monter(AdminEnrolmentCodes)
    expect(w.find('.empty-state').text()).toContain('Aucun résultat')
    await boutons(w, 'Effacer les filtres')[0].trigger('click')
    expect(codes.effacerFiltres).toHaveBeenCalledTimes(1)
  })

  it('erreur de chargement : « Réessayer » relit la page, sur une panne passagère seulement', async () => {
    doubler({ classes: ref([]), total: ref(null), error: ref('Accès refusé.'), peutReessayer: ref(false) })
    expect(boutons(monter(AdminEnrolmentCodes), 'Réessayer')).toHaveLength(0)
    doubler({ classes: ref([]), total: ref(null), error: ref('Service indisponible.'), peutReessayer: ref(true) })
    const w = monter(AdminEnrolmentCodes)
    expect(w.find('.empty-state').exists()).toBe(false)
    await boutons(w, 'Réessayer')[0].trigger('click')
    expect(codes.load).toHaveBeenCalledTimes(2)
  })

  it('un succès dans la fenêtre relit la liste et propose « Voir la classe »', async () => {
    creerClasse.mockResolvedValue({ data: { id: 42, libelle: '5e D fictive' } })
    const w = monter(AdminEnrolmentCodes)
    await boutons(w, 'Nouvelle classe')[0].trigger('click')
    await flushPromises()
    await w.find('[role="dialog"] [data-champ="libelle"]').setValue('5e D fictive')
    // #868-a (modification DÉCLARÉE) : la capacité est un choix obligatoire (CL09).
    await w.find('[role="dialog"] input[type="radio"][value="sans_limite"]').setValue(true)
    await w.find('[role="dialog"] form').trigger('submit')
    await flushPromises()
    expect(w.find('[role="dialog"]').exists()).toBe(false)
    expect(codes.load).toHaveBeenCalledTimes(2)
    expect(w.find('.classe-creee[role="status"]').text()).toContain('Classe « 5e D fictive » créée.')
  })
})

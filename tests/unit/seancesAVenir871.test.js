/**
 * #871 (recette du 22/12) — les séances et les visios à venir se retrouvent.
 *
 * - SEA02 : la période de formation retient une séance par SA classe, lue là où le serveur la met : `classe.id`
 *   (SeanceCalendarProjection::project, lms_backend app/Services/Seances/SeanceCalendarProjection.php:43-74, plus
 *   `can_be_edited` et `can_take_attendance` de SeancesLocalesVisibles::projeter). Aucune clé `classe_id` à la racine :
 *   la lire vidait l'écran dès qu'une période était « en cours ».
 * - SEA03 / VIS01 : le serveur lit d'AUJOURD'HUI à aujourd'hui + N jours (LocalSeancesListReader:36-37,
 *   SeancesListQueryService:82-83) ; les choix le disent (« Aujourd'hui », « À venir : N prochains jours »), « À venir »
 *   est le défaut, et les bornes affichées sont celles de `meta`.
 * - SEA05 : « Dates des séances » et « Période de formation ».
 * - « Détails » ouvre la fiche de la séance (un lien : souris et clavier) ; la liste vide des visios mène aux séances.
 * - SEA03 : la séance créée que les filtres masquent s'ouvre par un lien.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import api from '@/services/api'
import { useFiltreDePeriode } from '@/composables/useFiltreDePeriode'
import FiltreDePeriode from '@/components/admin/FiltreDePeriode.vue'
import SeancesFilters from '@/components/admin/SeancesFilters.vue'
import VisioFilters from '@/components/admin/VisioFilters.vue'
import SeancesList from '@/components/admin/SeancesList.vue'
import VisioGrid from '@/components/admin/VisioGrid.vue'
import SeanceCreeeMasquee from '@/components/seances/SeanceCreeeMasquee.vue'
import { DATES_DES_SEANCES, DATES_DES_VISIOS, phraseDesBornes } from '@/utils/datesAVenir'

const lireSource = (f) => readFileSync(resolve(process.cwd(), f), 'utf-8')
const RouterLinkStub = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const global = { stubs: { 'router-link': RouterLinkStub, RouterLink: RouterLinkStub } }

/** Une carte de la liste, dans la forme EXACTE de SeanceCalendarProjection::project (+ projeter). */
function carteDuServeur(id, classeId) {
  return {
    id,
    klassci_seance_id: null,
    titre: 'Créer une page web avec HTML et CSS',
    type_seance: 'tp',
    date_seance: '2026-12-23',
    date_debut: '2026-12-23T10:00:00.000000Z',
    date_fin: '2026-12-23T12:00:00.000000Z',
    heure_debut: '10:00',
    heure_fin: '12:00',
    heure_fin_estimee: true,
    salle: null,
    programmation: { date: '2026-12-23', heure_debut: '2026-12-23T10:00:00.000000Z', heure_fin: '2026-12-23T12:00:00.000000Z', heure_fin_estimee: true, salle: null },
    matiere: { id: 7, libelle: 'Développement web', nom: 'Développement web', code: null },
    classe: classeId === null ? { id: null, libelle: null, nom: null, name: null, effectif: 0 }
      : { id: classeId, libelle: 'Programmation A', nom: 'Programmation A', name: 'Programmation A', effectif: 12 },
    enseignant: { id: 3, nom: 'MD Test', prenom: '' },
    visio: { enabled: false, active: false, status: null, room_id: null, started_at: null, ended_at: null, participants_count: 0, presences_arretees: false },
    statut: 'programme',
    visio_enabled: false,
    visio_type: null,
    visio_room_id: null,
    visio_active: false,
    visio_status: null,
    visio_started_at: null,
    visio_ended_at: null,
    visio_participants_count: 0,
    visio_presences_arretees: false,
    can_be_edited: true,
    can_take_attendance: false,
  }
}

const ANNEE = { id: 4, libelle: 'ANNEE', status: 'publiee', en_cours: true }
let adaptateurOrigine

beforeEach(() => {
  setActivePinia(createPinia())
  adaptateurOrigine = api.defaults.adapter
})
afterEach(() => {
  api.defaults.adapter = adaptateurOrigine
})

describe('SEA02 — la période retient la séance par sa classe, lue dans la forme du serveur', () => {
  it('la séance de la classe de la période en cours est gardée ; celle d’une autre classe ou sans classe, non', async () => {
    api.defaults.adapter = async (config) => ({
      status: 200, statusText: '', headers: { 'content-type': 'application/json' }, config,
      data: JSON.stringify({ success: true, data: [ANNEE], meta: { current_page: 1, last_page: 1 } }),
    })
    const f = useFiltreDePeriode()
    await f.charger()
    expect(f.choix.value).toBe(4)
    const classes = [{ id: 11, periode: { id: 4, libelle: 'ANNEE' } }, { id: 12, periode: null }]
    const seances = [carteDuServeur(101, 11), carteDuServeur(102, 12), carteDuServeur(103, null)]
    expect('classe_id' in seances[0]).toBe(false)
    expect(f.seancesRetenues(seances, classes).map((s) => s.id)).toEqual([101])
  })
})

describe('SEA03 / VIS01 — les choix des dates disent ce que lit le serveur', () => {
  it('« Aujourd’hui » vaut 0 jour ; les autres choix sont « À venir : N prochains jours », jamais « derniers »', () => {
    for (const choix of [DATES_DES_SEANCES, DATES_DES_VISIOS]) {
      expect(choix[0]).toEqual({ valeur: '0', libelle: 'Aujourd’hui' })
      for (const c of choix.slice(1)) expect(c.libelle).toBe(`À venir : ${c.valeur} prochains jours`)
      expect(choix.some((c) => /derni/i.test(c.libelle))).toBe(false)
    }
    expect(DATES_DES_SEANCES.map((c) => c.valeur)).toEqual(['0', '7', '14', '30', '60', '90'])
    expect(DATES_DES_VISIOS.map((c) => c.valeur)).toEqual(['0', '7', '14', '30'])
  })

  it('les bornes de `meta`, au jour près, sans décalage de fuseau ; rien d’inventé sans elles', () => {
    expect(phraseDesBornes({ date_debut: '2026-12-25', date_fin: '2027-01-24' }, 'Séances')).toBe('Séances du 25 décembre 2026 au 24 janvier 2027')
    expect(phraseDesBornes({ date_debut: '2026-12-25', date_fin: '2026-12-25' }, 'Visios')).toBe('Visios du jour : 25 décembre 2026')
    expect(phraseDesBornes(null, 'Séances')).toBe(null)
    expect(phraseDesBornes({ date_debut: '2026-12-25' }, 'Séances')).toBe(null)
    expect(phraseDesBornes({ date_debut: 'demain', date_fin: '2026-12-25' }, 'Séances')).toBe(null)
  })
})

describe('SEA05 et la barre des séances', () => {
  const monter = (props = {}) => mount(SeancesFilters, { props: { days: '30', teachers: [], classes: [], ...props } })

  it('« Dates des séances », « À venir : 30 prochains jours » par défaut, « Aujourd’hui » en tête', () => {
    const w = monter()
    expect(w.findAll('.filter-label').map((l) => l.text())).toContain('Dates des séances')
    expect(w.findAll('.filter-label').map((l) => l.text())).not.toContain('Période')
    const dates = w.findAll('select')[0]
    expect(dates.findAll('option').map((o) => o.text())).toEqual(DATES_DES_SEANCES.map((c) => c.libelle))
    expect(dates.element.options[dates.element.selectedIndex].text).toBe('À venir : 30 prochains jours')
  })

  it('les bornes lues par le serveur sont dites dans la barre ; sans elles, aucune phrase', () => {
    expect(monter({ bornes: { date_debut: '2026-12-25', date_fin: '2027-01-24' } }).find('.filter-bornes').text())
      .toBe('Séances du 25 décembre 2026 au 24 janvier 2027')
    expect(monter().find('.filter-bornes').exists()).toBe(false)
  })

  it('le filtre de période se nomme « Période de formation »', () => {
    const w = mount(FiltreDePeriode, { props: { periodes: [ANNEE], modelValue: 4 } })
    expect(w.find('.filtre-periode-libelle').text()).toBe('Période de formation')
  })
})

describe('VIS01 — la barre des visios', () => {
  const monter = (props = {}) => mount(VisioFilters, { props: { days: '7', status: '', search: '', ...props } })

  it('« Dates des visios », « À venir : 7 prochains jours » par défaut ; « Aujourd’hui » envoie 0', async () => {
    const w = monter()
    expect(w.findAll('.filter-label').map((l) => l.text())).toContain('Dates des visios')
    const dates = w.findAll('select')[0]
    expect(dates.findAll('option').map((o) => o.text())).toEqual(DATES_DES_VISIOS.map((c) => c.libelle))
    expect(dates.element.options[dates.element.selectedIndex].text).toBe('À venir : 7 prochains jours')
    await dates.setValue('0')
    expect(w.emitted('update:days')[0]).toEqual(['0'])
    expect(w.emitted('reload')).toBeTruthy()
  })

  it('les bornes lues par le serveur sont dites', () => {
    expect(monter({ bornes: { date_debut: '2026-12-25', date_fin: '2027-01-01' } }).find('.filter-bornes').text())
      .toBe('Visios du 25 décembre 2026 au 1 janvier 2027')
  })
})

describe('« Détails » ouvre la fiche de la séance (un lien : souris et clavier)', () => {
  it('sur la carte d’une visio', () => {
    const visio = { id: 42, matiere: 'Maths', classe: '6e A', enseignant: 'Zoé', date_debut: null, date_fin: null, status: 'scheduled' }
    const w = mount(VisioGrid, {
      global,
      props: { visioconferences: [visio], getStatusLabel: () => 'Planifiée', formatDate: () => '', formatTime: () => '' },
    })
    const details = w.findAll('a').find((a) => a.text().includes('Détails'))
    expect(details?.attributes('href')).toBe('/seances/42')
    expect(w.findAll('button').some((b) => b.text().includes('Détails'))).toBe(false)
  })

  it('sur la carte d’une séance, visio programmée ou non', () => {
    const w = mount(SeancesList, { global, props: { seances: [carteDuServeur(101, 11), { ...carteDuServeur(102, 11), visio_enabled: true }] } })
    const liens = w.findAll('a').filter((a) => a.text().includes('Détails')).map((a) => a.attributes('href'))
    expect(liens).toEqual(['/seances/101', '/seances/102'])
  })

  it('les écrans ne câblent plus de « Détails » inerte', () => {
    expect(lireSource('src/composables/useAdminVisio.js')).not.toMatch(/viewVisioDetails|TODO: Ouvrir/)
    expect(lireSource('src/composables/useAdminSeances.js')).not.toMatch(/viewSeanceDetails|TODO: Ouvrir/)
  })
})

describe('VIS01 — la liste vide des visios mène aux séances à programmer', () => {
  it('« Voir les séances à programmer en visio » vers /admin/seances', () => {
    const source = lireSource('src/views/admin/AdminVisio.vue')
    expect(source).toMatch(/<router-link\s+to="\/admin\/seances"[^>]*>\s*Voir les séances à programmer en visio\s*<\/router-link>/)
  })
})

describe('SEA03 — la séance créée, masquée par les filtres, s’ouvre par un lien', () => {
  const monter = (props) => mount(SeanceCreeeMasquee, { global, props })

  it('créée et absente de la liste : le lien vers sa fiche', () => {
    const w = monter({ id: 77, seances: [carteDuServeur(101, 11)], chargement: false })
    expect(w.text()).toContain('Les filtres actuels masquent la séance que vous venez de créer.')
    expect(w.find('a').attributes('href')).toBe('/seances/77')
    expect(w.find('a').text()).toBe('Ouvrir la séance')
  })

  it('rien quand elle paraît, pendant le chargement, ou sans séance créée', () => {
    expect(monter({ id: 101, seances: [carteDuServeur(101, 11)], chargement: false }).html()).not.toContain('Ouvrir la séance')
    expect(monter({ id: 77, seances: [], chargement: true }).html()).not.toContain('Ouvrir la séance')
    expect(monter({ id: null, seances: [], chargement: false }).html()).not.toContain('Ouvrir la séance')
  })

  it('les trois écrans qui créent une séance le montent', () => {
    for (const vue of ['src/views/admin/AdminSeances.vue', 'src/views/coordinateur/SeanceManagement.vue', 'src/views/TeacherSeances.vue']) {
      expect(lireSource(vue)).toMatch(/<SeanceCreeeMasquee[\s\S]*?:id="idEnEvidence"/)
    }
  })
})

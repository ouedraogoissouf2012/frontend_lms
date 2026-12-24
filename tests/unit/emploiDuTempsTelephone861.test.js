/**
 * #861 (remarque n° 10 du test 2) — l'emploi du temps au téléphone.
 *   - UNE règle : le mois n'est proposé que s'il tient dans l'écran. Un seul seuil, la largeur dont la grille a besoin
 *     (640 px) : constante JS et variable SCSS, comparées ici ; l'Emploi du temps (apprenant et enseignant, même
 *     composant) montre sa liste en dessous, le Calendrier de l'année s'ouvre en « Liste » et ne propose plus « Mois » ;
 *   - toucher une SÉANCE de la liste ouvre sa fiche (`/seances/:id#visio`) ; une évaluation garde la fenêtre ;
 *   - la fiche, ouverte sur `#visio`, amène son bloc d'action au centre (c'est l'application qui la positionne) ;
 *   - la fenêtre « Rejoindre le cours » : pied de boutons hors de la zone qui défile, centrage sûr, textes inchangés.
 */
import { readFileSync } from 'node:fs'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { push, route } = vi.hoisted(() => ({ push: vi.fn(), route: { params: { id: '12' }, query: {}, hash: '' } }))

vi.mock('vue-router', () => ({ useRouter: () => ({ push, back: vi.fn() }), useRoute: () => route }))
vi.mock('@/composables/useCalendarEvents', async () => {
  const { ref: r } = await import('vue')
  return {
    useCalendarEvents: () => ({
      events: r([]), matieres: r([]), classes: r([]), enseignants: r([]), loading: r(false), refreshing: r(false),
      error: r(''), information: r(''), loadEvents: vi.fn(), refreshData: vi.fn(() => Promise.resolve()),
    }),
  }
})
vi.mock('@/composables/useJoursFermes', async () => {
  const { ref: r } = await import('vue')
  return { useJoursFermes: () => ({ joursFermes: r([]), erreurJoursFermes: r('') }) }
})
vi.mock('@/services/lms', () => ({ default: {}, lmsService: { hideSeance: vi.fn(), startVisio: vi.fn() } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ currentUser: { name: 'Compte' } }) }))
vi.mock('@/composables/useTrackedVisioJoin', () => ({ useTrackedVisioJoin: () => ({ joinTrackedVisio: vi.fn() }) }))
vi.mock('@/composables/useStartEvaluation', () => ({ useStartEvaluation: () => ({ ouvrirEvaluation: vi.fn() }) }))
vi.mock('@/services/visioFeedback', () => ({ notifyVisioError: vi.fn(), notifyVisioWarning: vi.fn() }))

import { GRILLE_LARGEUR_MIN, REQUETE_GRILLE_TIENT } from '@/constants/grilleCalendrier'
import { useGrilleTient } from '@/composables/useGrilleTient'
import { actionDuToucher, evenementsDuMois } from '@/utils/agendaDuTelephone'
import { ANCRE_ACTION_VISIO, routeVersLAction } from '@/utils/ficheDeSeance'
import { useAncreDeLaFiche } from '@/composables/useAncreDeLaFiche'
import UniversalCalendar from '@/components/calendar/UniversalCalendar.vue'
import StudentSchedule from '@/views/student/StudentSchedule.vue'
import TeacherSchedule from '@/views/teacher/TeacherSchedule.vue'
import SeanceDetailsVisio from '@/components/seances/SeanceDetailsVisio.vue'
import VisioJoinChoice from '@/components/visio/VisioJoinChoice.vue'

const lire = (chemin) => readFileSync(chemin, 'utf8')
const SEANCE = { id: 'seance-12', title: 'Maths', start: '2026-12-24T10:00:00', extendedProps: { eventType: 'seance', data: { id: 12 } } }
const EVALUATION = { id: 'eval-3', title: 'Devoir', start: '2026-12-24T14:00:00', extendedProps: { eventType: 'evaluation', data: { id: 3 } } }

/** Une doublure de `matchMedia` : `largeur` décide de la réponse à la requête du seuil, `changer` la fait évoluer. */
function doublureMatchMedia(largeur) {
  const ecouteurs = []
  const mql = {
    get matches() { return largeur > GRILLE_LARGEUR_MIN },
    addEventListener: (_, f) => ecouteurs.push(f),
    removeEventListener: (_, f) => ecouteurs.splice(ecouteurs.indexOf(f), 1),
  }
  window.matchMedia = vi.fn(() => mql)
  return { changer: (l) => { largeur = l; ecouteurs.forEach((f) => f({ matches: mql.matches })) }, ecouteurs }
}

beforeEach(() => {
  push.mockReset()
  route.hash = ''
})
afterEach(() => {
  delete window.matchMedia
})

describe('#861 — un seul seuil : la largeur dont la grille a besoin', () => {
  it('la constante JS vaut 640, et la requête dit « la grille tient » au-delà', () => {
    expect(GRILLE_LARGEUR_MIN).toBe(640)
    expect(REQUETE_GRILLE_TIENT).toBe('(min-width: 641px)')
  })

  it('la variable SCSS vaut la constante JS', () => {
    const scss = lire('src/assets/styles/_grille-calendrier.scss')
    expect(scss).toMatch(new RegExp(`\\$grille-largeur-min:\\s*${GRILLE_LARGEUR_MIN}px`))
  })

  it('grille, liste et sélecteur de vue basculent au MÊME seuil (le partiel), plus aucun 520 px pour eux', () => {
    for (const fichier of ['UniversalCalendar', 'CalendarCompactAgenda', 'CalendarViewSelector']) {
      const source = lire(`src/components/calendar/${fichier}.vue`)
      expect(source, fichier).toContain("@use '../../assets/styles/grille-calendrier'")
      expect(source, fichier).toContain('@include grille.ne-tient-pas')
    }
    expect(lire('src/components/calendar/CalendarCompactAgenda.vue')).not.toContain('520px')
    expect(lire('src/components/calendar/CalendarViewSelector.vue')).not.toContain('520px')
    expect(lire('src/components/calendar/UniversalCalendar.vue'))
      .toMatch(/@include grille\.ne-tient-pas\s*\{\s*\.desktop-calendar-surface\s*\{\s*display:\s*none/)
    expect(lire('src/components/calendar/CalendarCompactAgenda.vue'))
      .toMatch(/@include grille\.ne-tient-pas\s*\{\s*\.compact-agenda\s*\{\s*display:\s*block/)
    expect(lire('src/components/calendar/CalendarViewSelector.vue'))
      .toMatch(/@include grille\.ne-tient-pas\s*\{\s*\.view-selector\s*\{\s*display:\s*none/)
  })

  it('aucune grille n’est plus rendue sous 641 px : la grille de 640 px forcée (CalendarView) est retirée', () => {
    expect(lire('src/components/calendar/CalendarView.vue')).not.toMatch(/min-width:\s*640px/)
  })
})

describe('#861 — useGrilleTient suit la largeur', () => {
  const harnais = () => {
    let etat
    const w = mount(defineComponent({ setup() { etat = useGrilleTient(); return () => h('div') } }))
    return { w, etat }
  }

  it('390 px : la grille ne tient pas ; 1920 px : elle tient', () => {
    doublureMatchMedia(390)
    expect(harnais().etat.grilleTient.value).toBe(false)
    doublureMatchMedia(1920)
    expect(harnais().etat.grilleTient.value).toBe(true)
  })

  it('interroge la requête du seuil, suit un changement, et se détache au démontage', () => {
    const d = doublureMatchMedia(1920)
    const { w, etat } = harnais()
    expect(window.matchMedia).toHaveBeenCalledWith(REQUETE_GRILLE_TIENT)
    d.changer(600)
    expect(etat.grilleTient.value).toBe(false)
    w.unmount()
    expect(d.ecouteurs).toHaveLength(0)
  })

  it('sans matchMedia (jsdom) : la grille est réputée tenir, rien ne change pour les autres écrans', () => {
    expect(harnais().etat.grilleTient.value).toBe(true)
  })
})

describe('#861 — toucher une séance de la liste ouvre sa fiche', () => {
  it('une séance : l’action « ouvrirFiche » avec ses données ; une évaluation : aucune (la fenêtre)', () => {
    expect(actionDuToucher(SEANCE)).toEqual({ type: 'ouvrirFiche', data: { id: 12 } })
    expect(actionDuToucher(EVALUATION)).toBeNull()
  })

  it('la liste garde les événements du mois affiché seulement (inchangé)', () => {
    const autre = { ...SEANCE, id: 'x', start: '2027-01-02T10:00:00' }
    expect(evenementsDuMois([SEANCE, autre, { start: 'n’importe quoi' }], new Date('2026-12-15')).map((e) => e.id)).toEqual(['seance-12'])
  })

  it('la route de la fiche vise son bloc d’action', () => {
    expect(ANCRE_ACTION_VISIO).toBe('visio')
    expect(routeVersLAction(12)).toEqual({ path: '/seances/12', hash: '#visio' })
  })

  const monterCalendrier = () => mount(UniversalCalendar, {
    props: { userRole: 'student', connecte: true },
    global: {
      stubs: {
        CalendarNavigation: true,
        CalendarFilters: true,
        CalendarView: { template: '<div />', setup(_, { expose }) { expose({ getApi: () => null }) } },
        CalendarCompactAgenda: { name: 'CalendarCompactAgenda', props: ['events'], emits: ['select'], template: '<div />' },
        CalendarLegend: true,
        EventDetailModal: { name: 'EventDetailModal', props: ['event', 'userRole'], template: '<div class="modale" />' },
      },
    },
  })

  it('UniversalCalendar : une séance touchée émet « ouvrirFiche », sans ouvrir la fenêtre', async () => {
    const w = monterCalendrier()
    w.findComponent({ name: 'CalendarCompactAgenda' }).vm.$emit('select', SEANCE)
    await nextTick()
    expect(w.emitted('event-action')).toEqual([[{ type: 'ouvrirFiche', data: { id: 12 } }]])
    expect(w.find('.modale').exists()).toBe(false)
  })

  it('UniversalCalendar : une évaluation touchée ouvre la fenêtre, comme avant', async () => {
    const w = monterCalendrier()
    w.findComponent({ name: 'CalendarCompactAgenda' }).vm.$emit('select', EVALUATION)
    await nextTick()
    expect(w.emitted('event-action')).toBeUndefined()
    expect(w.findComponent({ name: 'EventDetailModal' }).props('event')).toEqual(EVALUATION)
  })

  it.each([['apprenant', StudentSchedule], ['enseignant', TeacherSchedule]])('%s : « ouvrirFiche » mène à /seances/:id#visio', async (_, Vue) => {
    const w = mount(Vue, {
      global: {
        stubs: {
          DashboardLayout: { template: '<div><slot /></div>' },
          UniversalCalendar: { template: '<button class="fiche" @click="$emit(\'event-action\', { type: \'ouvrirFiche\', data: { id: 12 } })" />' },
        },
      },
    })
    await w.find('.fiche').trigger('click')
    await flushPromises()
    expect(push).toHaveBeenCalledWith({ path: '/seances/12', hash: '#visio' })
  })
})

describe('#861 — la fiche ouverte sur #visio amène son bloc d’action au centre', () => {
  let bloc
  beforeEach(() => {
    bloc = document.createElement('div')
    bloc.id = ANCRE_ACTION_VISIO
    bloc.scrollIntoView = vi.fn()
    document.body.appendChild(bloc)
  })
  afterEach(() => bloc.remove())

  const harnais = (pret) => mount(defineComponent({ setup() { useAncreDeLaFiche(pret); return () => h('div') } }))

  it('avec #visio : une fois la séance prête, le bloc est centré, UNE fois', async () => {
    route.hash = '#visio'
    const pret = ref(false)
    harnais(pret)
    await nextTick()
    expect(bloc.scrollIntoView).not.toHaveBeenCalled()
    pret.value = true
    await flushPromises()
    expect(bloc.scrollIntoView).toHaveBeenCalledWith({ block: 'center' })
    pret.value = false
    await flushPromises()
    pret.value = true
    await flushPromises()
    expect(bloc.scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('sans #visio : la fiche n’est pas déplacée', async () => {
    const pret = ref(true)
    harnais(pret)
    await flushPromises()
    expect(bloc.scrollIntoView).not.toHaveBeenCalled()
  })

  it('SeanceDetails branche l’ancre sur la séance chargée', () => {
    const source = lire('src/views/seances/SeanceDetails.vue')
    expect(source).toContain("import { useAncreDeLaFiche } from '@/composables/useAncreDeLaFiche'")
    expect(source).toMatch(/useAncreDeLaFiche\(computed\(\(\) => !loading\.value && Boolean\(seance\.value\)\)\)/)
  })

  it('le bloc d’action de l’apprenant porte l’ancre et contient « Rejoindre le cours »', () => {
    const w = mount(SeanceDetailsVisio, {
      props: { visio: { enabled: true, status: 'active', window: {} }, seance: { id: 12 }, isTeacher: false, isStudent: true },
    })
    expect(w.find(`#${ANCRE_ACTION_VISIO}`).text()).toContain('Rejoindre le cours')
  })

  it('le bloc d’action de l’enseignant porte l’ancre et contient son bouton', () => {
    const w = mount(SeanceDetailsVisio, {
      props: { visio: { enabled: true, status: 'active', window: {} }, seance: { id: 12 }, isTeacher: true, isStudent: false },
    })
    expect(w.find(`#${ANCRE_ACTION_VISIO}`).text()).toContain('Rejoindre le cours')
  })
})

describe('#861 — la fenêtre « Rejoindre le cours » tient dans 390 px', () => {
  it('les deux boutons sont dans un pied HORS de la zone qui défile', () => {
    const w = mount(VisioJoinChoice)
    const corps = w.find('.mode-choix__corps')
    expect(corps.exists()).toBe(true)
    expect(corps.find('.mode-choix__actions').exists()).toBe(false)
    expect(w.find('.mode-choix__carte > .mode-choix__actions').text()).toContain('Rejoindre le cours')
    expect(corps.text()).toContain('Enregistrement de la séance')
  })

  // #859 a ensuite corrigé les accents (« Économie de données », « Vidéo complète ») : l'ordre reste celui de #861.
  it('aucun texte déplacé : les mêmes textes, dans le même ordre', () => {
    const texte = mount(VisioJoinChoice).text()
    const attendus = ['Comment souhaitez-vous suivre', 'Audio seul', 'Économie de données', 'Vidéo complète',
      'Estimation de la', 'Enregistrement de la séance', 'Ne pas rejoindre', 'Rejoindre le cours']
    const positions = attendus.map((t) => texte.indexOf(t))
    expect(positions.every((p) => p >= 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })

  it('centrage sûr, hauteur de l’écran visible, pied qui passe à la ligne au lieu de déborder à gauche', () => {
    const style = lire('src/components/visio/VisioJoinChoice.vue').split('<style scoped>')[1]
    expect(style).toMatch(/\.mode-choix__carte\s*\{[^}]*margin:\s*auto/)
    expect(style).toMatch(/max-height:\s*calc\(100dvh - 2rem\)/)
    expect(style).not.toContain('90vh')
    expect(style).not.toContain('flex-end')
    expect(style).toMatch(/\.mode-choix__actions\s*\{[^}]*flex-wrap:\s*wrap/)
    expect(style).toMatch(/\.mode-choix__corps\s*\{[^}]*overflow-y:\s*auto/)
  })
})

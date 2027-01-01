/**
 * #913 (F3) — la fiche de classe de l'apprenant (`/student/classes/:id`), montée sur deux réponses à la forme du
 * contrat (tests/fixtures/api/ficheDeClasse.js) : l'en-tête, la séance à la une, « Ce que vous avez manqué », le
 * programme semaine par semaine et ses gestes ; l'école KLASSCI sans assiduité ni période ; le refus du serveur.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { FICHE_AUTONOME, FICHE_KLASSCI, LU_A } from '../fixtures/api/ficheDeClasse'

const lireFicheDeClasse = vi.fn()
vi.mock('@/services/ficheDeClasse', () => ({ lireFicheDeClasse: (...a) => lireFicheDeClasse(...a), lireMesClasses: vi.fn() }))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: '21' } }), useRouter: () => ({ push: vi.fn() }) }))
// « Commencer » passe par la seule porte de démarrage d'une évaluation (garde demarrageEvaluationUnePorte).
const startEvaluation = vi.fn()
vi.mock('@/composables/useStartEvaluation', () => ({ useStartEvaluation: () => ({ startEvaluation: (...a) => startEvaluation(...a) }) }))

import StudentClasseFiche from '@/views/student/StudentClasseFiche.vue'

const monter = async (reponse) => {
  lireFicheDeClasse.mockImplementation(typeof reponse === 'function' ? reponse : async () => structuredClone(reponse))
  const w = mount(StudentClasseFiche, {
    global: {
      stubs: {
        DashboardLayout: { template: '<div><slot /></div>' },
        ContentLoader: true,
        RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)" v-bind="$attrs"><slot /></a>' },
      },
    },
  })
  await flushPromises()
  return w
}

const vers = (lien) => JSON.parse(lien.attributes('data-to'))
const ligne = (w, titre) => w.findAll('[data-test="fiche-ligne"]').find((l) => l.find('[data-test="fiche-ligne-titre"]').text() === titre)
const puces = (el) => el.findAll('[data-test="fiche-puce"]').map((p) => p.text())

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(LU_A))
  lireFicheDeClasse.mockReset()
})
afterEach(() => { vi.useRealTimers() })

describe('#913 — la fiche, école créée depuis le LMS (GMT+1)', () => {
  it('lit la fiche de la classe de la route, sans plage (le serveur choisit)', async () => {
    await monter(FICHE_AUTONOME)
    expect(lireFicheDeClasse).toHaveBeenCalledWith('21')
  })

  it('l’en-tête : nom, période et semaine, effectif, heure de l’école, charge, enseignants par leurs initiales', async () => {
    const w = await monter(FICHE_AUTONOME)
    expect(w.find('h1').text()).toBe('Terminale D2')
    expect(w.find('[data-test="fiche-periode"]').text()).toBe('Trimestre 2 · du lun. 4 janv. au ven. 26 mars')
    expect(w.text()).toContain('Semaine 3 sur 12')
    expect(w.text()).toContain('31 apprenants')
    expect(w.find('[data-test="fiche-fuseau"]').text()).toBe('Heures affichées : heure de Cotonou (GMT+1)')
    expect(w.find('[data-test="fiche-charge"]').text()).toBe('11 hde séances par semaine+ 1 hde séances facultatives1 à 2évaluations par semaine')
    expect(w.findAll('.enseignant').map((e) => [e.find('.enseignant-initiales').text(), e.find('strong').text(), e.find('.enseignant-texte span').text()]))
      .toEqual([['KY', 'Koffi Yao', 'Mathématiques'], ['AT', 'Awa Traoré', 'SVT, Physique']])
  })

  it('la séance en direct à la une : « Rejoindre la visio » mène à sa fiche de séance, et la suivante est dite', async () => {
    const w = await monter(FICHE_AUTONOME)
    const une = w.find('[data-test="fiche-a-la-une"]')
    expect(une.text()).toContain('En direct')
    expect(une.text()).toContain('depuis 10:00 · jusqu’à 12:00 GMT+1')
    const rejoindre = une.findAll('a').find((a) => a.text() === 'Rejoindre la visio')
    expect(vers(rejoindre)).toEqual({ name: 'seance-details', params: { id: '41' } })
    expect(une.text()).toContain('Ensuite : mer. 20 janv. à 11:00 · Brassage')
  })

  it('« Ce que vous avez manqué » : séances manquées et évaluations manquées, jamais la facultative', async () => {
    const w = await monter(FICHE_AUTONOME)
    const manques = w.find('[data-test="fiche-manques"]')
    expect(manques.text()).toContain('2 séances et 1 évaluation sur les semaines affichées.')
    expect(manques.findAll('[data-test="fiche-manque-titre"]').map((t) => t.text())).toEqual(['Manquée', 'Philosophie', 'Méiose'])
    const [, philosophie, meiose] = manques.findAll('[data-test="fiche-manque"]')
    const voir = philosophie.find('a')
    expect(voir.text()).toBe('Voir l’enregistrement')
    expect(voir.classes()).toContain('manque-bouton--accent')
    expect(vers(voir)).toEqual({ name: 'lesson-details', params: { id: '13' }, query: { chapitre: '35' } })
    expect(meiose.find('a').exists()).toBe(false)
    expect(meiose.text()).toContain('L’enseignant n’a pas accordé la diffusion de ses enregistrements.')
  })

  it('le programme : la semaine en cours ouverte, les autres repliées avec leur résumé et leurs manques', async () => {
    const w = await monter(FICHE_AUTONOME)
    const semaines = w.findAll('[data-test="fiche-semaine"]')
    expect(semaines.map((s) => [s.attributes('data-etat'), s.element.open])).toEqual([['terminee', false], ['terminee', false], ['en_cours', true]])
    expect(semaines[0].find('summary').text()).toContain('Semaine du lun. 4 janv. au dim. 10 janv.')
    expect(semaines[0].find('summary').text()).toContain('2 séances, 1 suivie, 1 manquée, 1 facultative, 1 évaluation corrigée')
    expect(puces(semaines[0].find('summary'))).toEqual(['Terminée', '1 manquée'])
    expect(w.find('[data-test="fiche-plus-tard"]').text()).toContain('2 semaines à venir · du lun. 25 janv. au dim. 7 févr.')
  })

  it('chaque ligne : heure dans le fuseau de l’école, statuts du serveur et son geste', async () => {
    const w = await monter(FICHE_AUTONOME)
    const suites = ligne(w, 'Suites')
    expect(suites.find('.ligne-heure').text()).toBe('10:00 – 12:00 GMT+1')
    expect(puces(suites)).toEqual(['En direct'])
    const cinetique = ligne(w, 'Cinétique')
    expect(puces(cinetique)).toEqual(['Suivie', 'Enregistrement disponible'])
    expect(cinetique.find('a').text()).toBe('Revoir l’enregistrement')
    expect(vers(cinetique.find('a'))).toEqual({ name: 'lesson-details', params: { id: '12' }, query: { chapitre: '34' } })
    const permanence = ligne(w, 'Permanence')
    expect(permanence.find('[data-test="fiche-facultatif"]').text()).toBe('Facultatif')
    expect(puces(permanence)).toEqual(['Non suivie'])
    const brassage = ligne(w, 'Brassage')
    expect(brassage.find('.ligne-heure').text()).toBe('11:00 – env. 13:00 GMT+1')
    expect(vers(brassage.find('a'))).toEqual({ name: 'seance-details', params: { id: '42' } })
    const aFaire = ligne(w, 'À faire')
    expect(puces(aFaire)).toEqual(['À faire'])
    expect(aFaire.text()).toContain('1 h · coefficient 2 · jusqu’au sam. 23 janv. à 00:00')
    expect(aFaire.find('a').exists()).toBe(false)
    await aFaire.find('button[data-geste="commencer"]').trigger('click')
    expect(startEvaluation).toHaveBeenCalledWith(expect.objectContaining({ id: 73, genre: 'evaluation' }))
    expect(puces(ligne(w, 'Corrigée visible'))).toEqual(['Corrigé · 15,5/20'])
  })

  it('le filtre « Facultatif » ne garde que les séances facultatives', async () => {
    const w = await monter(FICHE_AUTONOME)
    const bouton = w.findAll('[aria-label="Filtrer le programme"] button').find((b) => b.text() === 'Facultatif')
    await bouton.trigger('click')
    expect(bouton.attributes('aria-pressed')).toBe('true')
    expect(w.findAll('[data-test="fiche-ligne-titre"]').map((t) => t.text())).toEqual(['Permanence'])
  })
})

describe('#913 — la fiche, école KLASSCI', () => {
  it('ni période, ni « Suivie » ni « Manquée » sur une séance ; les manques ne sont que des évaluations', async () => {
    const w = await monter(FICHE_KLASSCI)
    expect(w.find('[data-test="fiche-periode"]').exists()).toBe(false)
    expect(w.find('[data-test="fiche-charge"]').exists()).toBe(false)
    expect(w.find('[data-test="fiche-fuseau"]').text()).toBe('Heures affichées : heure d’Abidjan (GMT)')
    const seances = w.findAll('[data-test="fiche-ligne"][data-genre="seance"]')
    expect(seances.flatMap(puces)).toEqual(['Terminée', 'À venir'])
    expect(w.findAll('[data-test="fiche-manque-titre"]').map((t) => t.text())).toEqual(['Évaluation manquée'])
    expect(w.find('[data-test="fiche-manques"]').text()).toContain('1 évaluation sur les semaines affichées.')
  })
})

describe('#913 — le refus du serveur', () => {
  it('le message du motif, dans une alerte ; « Réessayer » seulement sur une panne passagère', async () => {
    const refus = Object.assign(new Error('403'), { response: { status: 403 }, userMessage: 'Vous n’êtes pas inscrit dans cette classe : elle ne vous est pas ouverte.' })
    const w = await monter(async () => { throw refus })
    expect(w.find('[role="alert"]').text()).toBe('Vous n’êtes pas inscrit dans cette classe : elle ne vous est pas ouverte.')
    expect(w.find('.fiche-reessayer').exists()).toBe(false)

    const panne = Object.assign(new Error('503'), { response: { status: 503 }, userMessage: 'Le service est momentanément indisponible.' })
    const w2 = await monter(async () => { throw panne })
    expect(w2.find('.fiche-reessayer').exists()).toBe(true)
  })
})

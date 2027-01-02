/**
 * #913 (F5a) — l'onglet « Programme » de la fiche de classe du personnel (`ClasseProgrammeTab`), monté sur trois
 * réponses à la forme du contrat (tests/fixtures/api/ficheDeClassePersonnel.js) : chargé à sa première ouverture ;
 * l'enseignant voit « Mes séances » par défaut, puis « Toute la classe » sans les chiffres des collègues ; la gestion
 * voit tout ; l'école KLASSCI n'affiche aucune présence ; aucun pourcentage ; aucun lien d'apprenant.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { FICHE_FORMATEUR, FICHE_GESTION, FICHE_KLASSCI_FORMATEUR, LU_A } from '../fixtures/api/ficheDeClassePersonnel'

const lireFicheDeClasse = vi.fn()
vi.mock('@/services/ficheDeClasse', () => ({ lireFicheDeClasse: (...a) => lireFicheDeClasse(...a), lireMesClasses: vi.fn() }))
const startEvaluation = vi.fn()
vi.mock('@/composables/useStartEvaluation', () => ({ useStartEvaluation: () => ({ startEvaluation: (...a) => startEvaluation(...a) }) }))

import ClasseProgrammeTab from '@/components/classes/ClasseProgrammeTab.vue'

const monter = async (reponse, props = {}) => {
  lireFicheDeClasse.mockImplementation(typeof reponse === 'function' ? reponse : async () => structuredClone(reponse))
  const w = mount(ClasseProgrammeTab, {
    props: { classeId: 21, actif: true, ...props },
    global: {
      stubs: {
        ContentLoader: true,
        RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)" v-bind="$attrs"><slot /></a>' },
      },
    },
  })
  await flushPromises()
  return w
}

const ligne = (w, titre) => w.findAll('[data-test="fiche-ligne"]').find((l) => l.find('[data-test="fiche-ligne-titre"]').text() === titre)
const chiffres = (l) => l.findAll('[data-test="fiche-chiffre"]').map((c) => c.text())
const titres = (w) => w.findAll('[data-test="fiche-ligne-titre"]').map((t) => t.text())
const vers = (lien) => JSON.parse(lien.attributes('data-to'))
const portee = (w) => w.findAll('[data-test="fiche-portee"] button').map((b) => [b.text(), b.attributes('aria-pressed')])

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(LU_A))
  lireFicheDeClasse.mockReset()
})
afterEach(() => vi.useRealTimers())

describe('#913 F5a — l’onglet Programme, chargé à sa première ouverture', () => {
  it('rien n’est lu tant que l’onglet est fermé ; la fiche de l’espace source à la première ouverture, une seule fois', async () => {
    const w = await monter(FICHE_FORMATEUR, { actif: false })
    expect(lireFicheDeClasse).not.toHaveBeenCalled()
    await w.setProps({ actif: true })
    await flushPromises()
    expect(lireFicheDeClasse).toHaveBeenCalledTimes(1)
    expect(lireFicheDeClasse.mock.calls[0][0]).toBe(21)
    await w.setProps({ actif: false })
    await w.setProps({ actif: true })
    await flushPromises()
    expect(lireFicheDeClasse).toHaveBeenCalledTimes(1)
  })

  it('le titre de la classe n’est pas répété (l’en-tête de la page le porte déjà)', async () => {
    const w = await monter(FICHE_FORMATEUR)
    expect(w.find('[data-test="classe-programme"]').exists()).toBe(true)
    expect(w.find('#fiche-titre').exists()).toBe(false)
    expect(w.find('h1').exists()).toBe(false)
    expect(w.find('[data-test="fiche-programme"]').exists()).toBe(true)
  })

  it('un refus du serveur est dit, sans programme', async () => {
    const w = await monter(async () => { throw Object.assign(new Error('refus'), { response: { status: 403, data: { reason: 'class_not_taught' } } }) })
    expect(w.find('[role="alert"]').exists()).toBe(true)
    expect(w.find('[data-test="fiche-programme"]').exists()).toBe(false)
  })
})

describe('#913 F5a — l’enseignant de la classe', () => {
  it('« Mes séances » par défaut : ses lignes seules, sans le filtre par genre', async () => {
    const w = await monter(FICHE_FORMATEUR)
    expect(portee(w)).toEqual([['Mes séances', 'true'], ['Toute la classe', 'false']])
    expect(titres(w)).toEqual(['Cinétique', 'Devoir 1', 'Permanence', 'Contrôle', 'Suites', 'Brassage'])
    expect(w.find('[aria-label="Filtrer le programme"]').exists()).toBe(false)
  })

  it('ses chiffres : présents en nombres, « ouvert par », rappels ; les copies ; jamais de « % »', async () => {
    const w = await monter(FICHE_FORMATEUR)
    expect(chiffres(ligne(w, 'Cinétique'))).toEqual([
      '27 présents sur 31',
      'Enregistrement ouvert par 9 apprenants, dont 2 absents sur 4',
      'Rappels envoyés à 29 apprenants : dim. 3 janv. à 08:00, lun. 4 janv. à 07:45 · 2 apprenants ont coupé leurs rappels',
    ])
    expect(chiffres(ligne(w, 'Permanence'))).toEqual(['5 présents sur 31 (séance facultative)'])
    expect(chiffres(ligne(w, 'Devoir 1'))).toEqual(['24 copies rendues sur 31', '6 à corriger', 'Moyenne 12,5/20'])
    expect(w.find('[data-test="classe-programme"]').text()).not.toContain('%')
  })

  it('la liste des absents se déplie : qui a ouvert l’enregistrement, qui ne l’a pas ouvert, l’absence justifiée', async () => {
    const w = await monter(FICHE_FORMATEUR)
    const absents = ligne(w, 'Cinétique').find('[data-test="fiche-absents"]')
    expect(absents.element.tagName).toBe('DETAILS')
    expect(absents.find('summary').text()).toBe('Absents (4) : qui a ouvert l’enregistrement')
    const lus = absents.findAll('[data-test="fiche-absent"]').map((a) => a.text().replace(/\s+/g, ' '))
    expect(lus).toHaveLength(4)
    expect(lus[0]).toContain('Mariam Coulibaly')
    expect(lus[0]).toContain('pas encore ouvert')
    expect(lus[1]).toContain('ouvert le ven. 8 janv.')
    expect(lus[2]).toContain('absence justifiée')
    expect(ligne(w, 'Permanence').find('[data-test="fiche-absents"]').exists()).toBe(false)
  })

  it('la séance en direct : les connectés, sur la ligne et à la une', async () => {
    const w = await monter(FICHE_FORMATEUR)
    expect(chiffres(ligne(w, 'Suites'))[0]).toBe('26 connectés sur 31')
    expect(w.find('[data-test="fiche-a-la-une"]').text()).toContain('26 connectés sur 31')
  })

  it('ses gestes : « Corriger (6) », « Fiche de séance », « Rejoindre la visio » ; aucun lien d’apprenant', async () => {
    const w = await monter(FICHE_FORMATEUR)
    const corriger = ligne(w, 'Devoir 1').find('[data-geste]')
    expect(corriger.text()).toBe('Corriger (6)')
    expect(vers(corriger)).toEqual({ name: 'EvaluationCorrections', params: { id: '71' } })
    expect(vers(ligne(w, 'Cinétique').find('[data-geste="fiche"]'))).toEqual({ name: 'seance-details', params: { id: '31' } })
    expect(ligne(w, 'Suites').find('[data-geste="rejoindre"]').text()).toContain('Rejoindre la visio')
    const cibles = w.findAll('[data-to]').map((a) => vers(a).name)
    expect(cibles).not.toContain('lesson-details')
    expect(cibles).not.toContain('EvaluationResults')
    expect(w.find('[data-geste="commencer"]').exists()).toBe(false)
  })

  it('« Toute la classe » : les lignes de la collègue, sans leurs chiffres, avec la mention', async () => {
    const w = await monter(FICHE_FORMATEUR)
    await w.findAll('[data-test="fiche-portee"] button')[1].trigger('click')
    expect(portee(w)).toEqual([['Mes séances', 'false'], ['Toute la classe', 'true']])
    for (const titre of ['Méiose', 'Devoir SVT']) {
      const l = ligne(w, titre)
      expect(chiffres(l)).toEqual([])
      expect(l.find('[data-test="fiche-chiffres-reserves"]').text()).toBe('Chiffres réservés à son enseignant')
      expect(l.find('[data-geste]').exists()).toBe(false)
    }
    expect(ligne(w, 'Cinétique').find('[data-test="fiche-chiffres-reserves"]').exists()).toBe(false)
  })
})

describe('#913 F5a — la gestion de l’école', () => {
  it('toute la classe, chiffres compris, sans choix de portée ; le filtre par genre reste', async () => {
    const w = await monter(FICHE_GESTION)
    expect(w.find('[data-test="fiche-portee"]').exists()).toBe(false)
    expect(w.find('[aria-label="Filtrer le programme"]').exists()).toBe(true)
    expect(titres(w)).toHaveLength(8)
    expect(chiffres(ligne(w, 'Méiose'))).toEqual(['30 présents sur 31'])
    expect(w.find('[data-test="fiche-chiffres-reserves"]').exists()).toBe(false)
  })

  it('ses gestes : la fiche de chaque séance, jamais « Corriger »', async () => {
    const w = await monter(FICHE_GESTION)
    expect(vers(ligne(w, 'Méiose').find('[data-geste="fiche"]'))).toEqual({ name: 'seance-details', params: { id: '32' } })
    expect(ligne(w, 'Devoir 1').find('[data-geste]').exists()).toBe(false)
    expect(w.find('[data-geste="corriger"]').exists()).toBe(false)
  })
})

describe('#913 F5a — école KLASSCI', () => {
  it('aucune présence : ni « présent », ni « absent », ni « % » ; les rappels restent', async () => {
    const w = await monter(FICHE_KLASSCI_FORMATEUR)
    const texte = w.find('[data-test="classe-programme"]').text()
    expect(texte).not.toMatch(/présent|Absents|%/)
    expect(chiffres(ligne(w, 'Séance passée'))).toEqual([])
    expect(chiffres(ligne(w, 'Séance à venir'))).toEqual(['Rappels envoyés à 3 apprenants : mer. 20 janv. à 09:00'])
  })
})

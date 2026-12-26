/**
 * #869 (recette du 22/12, ENS01 à ENS04, ENS07) — la page des enseignants (AdminEnseignants).
 *
 * ENS01 : « Ajouter un enseignant » au-dessus de la liste et dans la liste vide, qui ouvre la fenêtre de création de
 * compte, rôle Enseignant présélectionné. ENS02 : « Adresse e-mail », « Vous ajoutez un enseignant à <école>. ».
 * ENS03 : « Créer le compte et envoyer l'invitation », puis « Affecter des matières et des classes » (la fenêtre des
 * affectations du compte créé) ou « Plus tard ». ENS04 : ce que la page ne suit pas, et où lire ce qui est suivi.
 * ENS07 : « Comptes activés » à part d'« Affectés ». Seulement dans une école qui tient sa liste.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { computed, defineComponent, h, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'

const s = vi.hoisted(() => ({
  creerCompte: vi.fn(), load: vi.fn(), replace: vi.fn(), query: {}, liste: null, sourceLocale: null,
}))
vi.mock('@/services/adminUsers', () => ({ creerCompte: (...a) => s.creerCompte(...a) }))
vi.mock('@/services/klassci', () => ({ klassciService: { getAdminMatieres: () => Promise.resolve({ success: true, data: { matieres: [] } }) } }))
vi.mock('@/services/classesDeLEtablissement', () => ({ listerClassesDeLEtablissement: () => Promise.resolve([]) }))
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal()),
  useRoute: () => ({ query: s.query }),
  useRouter: () => ({ replace: s.replace, push: vi.fn() }),
}))
vi.mock('@/composables/useAdminEnseignants', () => ({
  useAdminEnseignants: () => {
    const selectedEnseignant = ref(null)
    return {
      enseignants: computed(() => s.liste.value), loading: ref(false), error: ref(null), canRetry: ref(false),
      sourceLocale: computed(() => s.sourceLocale.value), selectedEnseignant,
      nbEnseignants: computed(() => s.liste.value.length), totalMatieres: ref(1), totalClasses: ref(1),
      enseignantsAffectes: ref(1), comptesActives: ref(0),
      loadEnseignants: (...a) => s.load(...a),
      selectEnseignant: (e) => { selectedEnseignant.value = e },
      closeModal: () => { selectedEnseignant.value = null },
    }
  },
}))

import AdminEnseignants from '@/views/admin/AdminEnseignants.vue'

const Fente = defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) })
const ZOE = { id: 3, nom: 'Zoé Prof', email: 'zoe@e.test', activation_en_attente: false, matieres: [{ id: 1, nom: 'Maths', classes: [{ id: 10, nom: '6e A' }] }] }

function ecole({ locale = true } = {}) {
  const auth = useAuthStore()
  auth.user = { id: 1, name: 'Ada Admin', role: 'admin' }
  auth.meta = { peut_inscrire_localement: locale, peut_gerer_catalogue_local: locale, institution_name: 'MD SCHOOL' }
}
const monter = () => mount(AdminEnseignants, {
  attachTo: document.body,
  global: { stubs: { DashboardLayout: Fente, RouterLink: RouterLinkStub, EnseignantDetailModal: true } },
})
const ajouter = () => document.querySelector('[data-test="ajouter-enseignant"]')
const dialogue = () => document.querySelector('[role="dialog"]')
const titreDuDialogue = () => document.getElementById(dialogue()?.getAttribute('aria-labelledby'))?.textContent
async function cliquer(el) {
  el.click()
  await flushPromises()
}
async function creer(w) {
  await cliquer(ajouter())
  await w.find('[data-champ="nom"]').setValue('Aminata Kouamé')
  await w.find('[data-champ="courriel"]').setValue('aminata@e.test')
  await w.find('form.compte-creation').trigger('submit')
  await flushPromises()
}

beforeEach(() => {
  setActivePinia(createPinia())
  s.creerCompte.mockReset().mockResolvedValue({ data: { id: 50, name: 'Aminata Kouamé', email: 'aminata@e.test', role: 'enseignant', activation_envoyee_a: 'aminata@e.test' } })
  s.load.mockReset().mockResolvedValue(undefined)
  s.replace.mockReset()
  s.query = {}
  s.liste = ref([ZOE])
  s.sourceLocale = ref(true)
})
afterEach(() => {
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('#869 — ENS01 : « Ajouter un enseignant »', () => {
  it('au-dessus de la liste remplie, à côté d’« Actualiser »', () => {
    ecole()
    const w = monter()
    expect(ajouter().textContent.trim()).toBe('Ajouter un enseignant')
    const actualiser = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Actualiser'))
    expect(actualiser.parentElement).toBe(ajouter().parentElement)
    expect(actualiser.parentElement.classList.contains('header-actions')).toBe(false)
    w.unmount()
  })

  it('dans la liste vide aussi, avec ce qui suivra', async () => {
    ecole()
    s.liste.value = []
    const w = monter()
    const premier = document.querySelector('[data-test="ajouter-premier-enseignant"]')
    expect(premier.textContent.trim()).toBe('Ajouter un enseignant')
    expect(w.find('.empty-state').text()).toContain('Ajoutez le premier : il recevra une invitation par e-mail.')
    await cliquer(premier)
    expect(titreDuDialogue()).toBe('Ajouter un enseignant')
    w.unmount()
  })

  it('école KLASSCI : ni bouton, ni fenêtre', () => {
    ecole({ locale: false })
    s.liste.value = []
    const w = monter()
    expect(ajouter()).toBe(null)
    expect(document.querySelector('[data-test="ajouter-premier-enseignant"]')).toBe(null)
    w.unmount()
  })
})

describe('#869 — ENS01 à ENS03 : la fenêtre de création, rôle Enseignant présélectionné', () => {
  it('le rôle Enseignant choisi ; « Adresse e-mail » ; l’école nommée ; le bouton dit l’invitation', async () => {
    ecole()
    const w = monter()
    await cliquer(ajouter())
    expect(titreDuDialogue()).toBe('Ajouter un enseignant')
    expect(w.find('[data-champ="role"]').element.value).toBe('enseignant')
    const courriel = w.find('[data-champ="courriel"]').element
    expect(document.querySelector(`label[for="${courriel.id}"]`).textContent.trim()).toBe('Adresse e-mail')
    expect(w.find('[data-test="creation-aide"]').text()).toContain('Vous ajoutez un enseignant à MD SCHOOL.')
    expect(w.find('form.compte-creation button[type="submit"]').text()).toBe('Créer le compte et envoyer l’invitation')
    expect(w.find('[data-test="annuler-creation"]').text()).toBe('Annuler')
    // La modale porte le titre : pas de second titre « Nouvel utilisateur » dans la fenêtre.
    expect(w.find('form.compte-creation h2').exists()).toBe(false)
    expect(document.activeElement).toBe(w.find('[data-champ="nom"]').element)
    w.unmount()
  })

  it('« Annuler » ferme la fenêtre et rend le focus à « Ajouter un enseignant »', async () => {
    ecole()
    const w = monter()
    ajouter().focus()
    await cliquer(ajouter())
    await cliquer(document.querySelector('[data-test="annuler-creation"]'))
    expect(dialogue()).toBe(null)
    expect(document.activeElement).toBe(ajouter())
    w.unmount()
  })

  it('après la création : la liste relue, le compte en évidence, la suite à la place du formulaire', async () => {
    ecole()
    const w = monter()
    await creer(w)
    expect(s.creerCompte).toHaveBeenCalledWith({ nom: 'Aminata Kouamé', courriel: 'aminata@e.test', role: 'enseignant' })
    expect(s.load).toHaveBeenCalledWith(true)
    expect(w.find('[data-test="etat-invitation"]').text()).toContain('envoyée à aminata@e.test, en attente d’activation')
    expect(w.find('[data-test="etat-affectations"]').text()).toContain('aucune matière ni classe')
    expect(w.find('[data-champ="nom"]').exists()).toBe(false)
    expect(w.find('[data-test="annuler-creation"]').text()).toBe('Fermer')
    s.liste.value = [ZOE, { id: 50, nom: 'Aminata Kouamé', email: 'aminata@e.test', activation_en_attente: true, matieres: [] }]
    await flushPromises()
    await cliquer(document.querySelector('[data-test="plus-tard"]'))
    expect(dialogue()).toBe(null)
    const cartes = w.findAll('.enseignant-card')
    expect(cartes.filter((c) => c.classes('carte-en-evidence')).map((c) => c.text())).toEqual([expect.stringContaining('Aminata Kouamé')])
    w.unmount()
  })

  it('« Affecter des matières et des classes » : la fenêtre des affectations du compte créé', async () => {
    ecole()
    const w = monter()
    await creer(w)
    s.liste.value = [ZOE, { id: 50, nom: 'Aminata Kouamé', email: 'aminata@e.test', activation_en_attente: true, matieres: [] }]
    await flushPromises()
    await cliquer(document.querySelector('[data-test="affecter-maintenant"]'))
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
    expect(titreDuDialogue()).toBe('Gérer les affectations de Aminata Kouamé')
    w.unmount()
  })
})

describe('#869 — ENS05 : « Gérer les affectations » depuis la carte, ou par ?affecter=<id>', () => {
  it('la carte ouvre la fenêtre de CET enseignant ; « Fermer » rend le focus', async () => {
    ecole()
    const w = monter()
    const bouton = document.querySelector('[data-test="gerer-affectations"]')
    bouton.focus()
    await cliquer(bouton)
    expect(titreDuDialogue()).toBe('Gérer les affectations de Zoé Prof')
    await cliquer(document.querySelector('[data-test="fermer-affectations"]'))
    expect(dialogue()).toBe(null)
    expect(document.activeElement).toBe(document.querySelector('[data-test="gerer-affectations"]'))
    w.unmount()
  })

  it('?affecter=3 (depuis la page des utilisateurs) : la fenêtre s’ouvre, le paramètre est retiré', async () => {
    ecole()
    s.query = { affecter: '3' }
    const w = monter()
    await flushPromises()
    expect(titreDuDialogue()).toBe('Gérer les affectations de Zoé Prof')
    expect(s.replace).toHaveBeenCalledWith({ query: {} })
    w.unmount()
  })

  it('école sans catalogue local : pas de « Gérer les affectations »', () => {
    ecole({ locale: false })
    const w = monter()
    expect(document.querySelector('[data-test="gerer-affectations"]')).toBe(null)
    w.unmount()
  })
})

describe('#869 — ENS04 et ENS07', () => {
  it('ENS04 : ce que la page ne suit pas, et les écrans qui mesurent les heures et les séances', () => {
    ecole()
    const w = monter()
    const phrase = w.find('[data-test="ce-qui-est-suivi"]')
    expect(phrase.text()).toContain('Les heures prévues et le taux de réalisation par matière ne sont pas suivis dans cette école.')
    expect(phrase.findAllComponents(RouterLinkStub).map((l) => [l.text(), l.props('to')]))
      .toEqual([['Heures des enseignants', '/admin/heures-enseignants'], ['Séances', '/admin/seances']])
    expect(w.text()).not.toContain('non suivis par le LMS')
    w.unmount()
  })

  it('ENS04 : le coordinateur lit ses séances sur sa page', () => {
    ecole()
    useAuthStore().user = { id: 2, name: 'Coord', role: 'coordinateur' }
    const w = monter()
    const liens = w.find('[data-test="ce-qui-est-suivi"]').findAllComponents(RouterLinkStub)
    expect(liens.at(1).props('to')).toBe('/coordinateur/seances')
    w.unmount()
  })

  it('ENS07 : « Comptes activés » à part, et le statut du compte sur la carte', () => {
    ecole()
    const w = monter()
    expect(w.find('[data-compteur="comptes-actives"] .stat-label').text()).toBe('Compte activé')
    expect(w.find('[data-compteur="affectes"] .stat-label').text()).toBe('Affecté')
    expect(w.find('[data-test="statut-compte"]').text()).toContain('Compte activé')
    w.unmount()
  })
})

/**
 * #944 (conséquence de #870) : le coefficient PROPRE à une classe (`classe_matiere.coefficient`) pondère toujours les
 * moyennes (lms_backend#1676 : celui de la classe, sinon celui de la matière, sinon 1), mais #870 l'avait retiré de la
 * fiche avec la colonne (ENS12). Il redevient consultable et modifiable HORS de la liste : « Coefficient dans cette
 * classe », sur la ligne, en fenêtre ; la valeur héritée de la matière est dite quand la classe n'en fixe aucun.
 *
 * Contrat existant, aucune règle nouvelle : `PATCH /classes/{c}/matieres/{m}` avec `coefficient` SEUL (entier de 1 à
 * 20, nul : celui de la matière s'applique) ; l'enseignant de la ligne, absent du corps, ne change pas
 * (UpdateClasseMatiereRequest). La réponse relue doit porter le coefficient écrit.
 *
 * Le VRAI client HTTP (api.js et ses intercepteurs) : seul l'adaptateur réseau est remplacé.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AxiosError } from 'axios'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/services/api'
import { endpoints } from '@/services/endpoints'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import ProgrammeGestion from '@/components/classes/ProgrammeGestion.vue'
import ClasseMatieresTab from '@/components/classes/ClasseMatieresTab.vue'

let adaptateurOrigine
let requetes

/** Un adaptateur qui répond selon la méthode et l'URL ; `[null]` : aucune réponse. */
function servir(routes) {
  api.defaults.adapter = async (config) => {
    const cle = `${config.method} ${config.url}`
    requetes.push({ cle, corps: config.data === undefined ? undefined : JSON.parse(config.data) })
    const [status, data] = routes[cle] ?? [599, { success: false }]
    if (status === null) throw new AxiosError('timeout of 15000ms exceeded', AxiosError.ECONNABORTED, config)
    const response = { status, statusText: '', data: JSON.stringify(data), headers: { 'content-type': 'application/json' }, config }
    if (status >= 200 && status < 300) return response
    throw new AxiosError(`HTTP ${status}`, AxiosError.ERR_BAD_REQUEST, config, {}, response)
  }
}

const ecritures = () => requetes.filter((r) => !r.cle.startsWith('get '))
const PROGRAMME = [
  // Un coefficient de classe posé (4) sur une matière de coefficient 2.
  { id: 5, nom: 'Maths fictive', coefficient: 2, coefficient_classe: 4, enseignants: [{ id: 31, nom: 'Awa Fictive' }] },
  // Aucun coefficient de classe : celui de la matière (3) s'applique.
  { id: 6, nom: 'SVT fictive', coefficient: 3, coefficient_classe: null, enseignants: [] },
  // Ni l'un ni l'autre : le neutre, 1.
  { id: 7, nom: 'Dessin fictif', coefficient: null, coefficient_classe: null, enseignants: [] },
]
const ENSEIGNANTS = { success: true, data: [{ id: 31, nom: 'Awa Fictive' }] }
const LIGNE = (m) => `patch ${endpoints.catalogue.ligneProgramme(12, m)}`
const RELUE = (m, coefficient) => [200, { success: true, data: { classe_id: 12, matiere_id: m, enseignant_id: null, coefficient } }]
const ACTION = '[data-test="coefficient-de-classe"]'

async function monterGestion(routes = {}) {
  servir({ [`get ${endpoints.lms.enseignants}`]: [200, ENSEIGNANTS], ...routes })
  const w = mount(ProgrammeGestion, { props: { classeId: 12, programme: PROGRAMME }, attachTo: document.body })
  await flushPromises()
  return w
}
const dialogue = () => document.querySelector('[role="dialog"]')
const titre = () => document.getElementById(dialogue()?.getAttribute('aria-labelledby'))?.textContent
const texte = (selecteur) => document.querySelector(selecteur)?.textContent.replace(/\s+/g, ' ').trim() ?? ''
const champ = () => document.querySelector('[data-champ="coefficient-de-classe"]')
async function ouvrir(w, ligne) {
  const bouton = w.findAll(ACTION)[ligne].element
  bouton.focus()
  bouton.click()
  await flushPromises()
  return bouton
}
async function saisir(valeur) {
  champ().value = valeur
  champ().dispatchEvent(new Event('input'))
  await flushPromises()
}
async function confirmerLaFenetre() {
  dialogue().querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
  await flushPromises()
}
function aide() {
  const ids = (champ().getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
  return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ').replace(/\s+/g, ' ')
}

beforeEach(() => {
  setActivePinia(createPinia())
  adaptateurOrigine = api.defaults.adapter
  requetes = []
})
afterEach(() => {
  api.defaults.adapter = adaptateurOrigine
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('#944 — l’action sur la ligne, jamais une colonne (ENS12)', () => {
  it('« Coefficient dans cette classe » sur chaque ligne de la gestion ; émet la ligne', async () => {
    const w = mount(ClasseMatieresTab, { props: { matieres: PROGRAMME, gerable: true } })
    const boutons = w.findAll(ACTION)
    expect(boutons.map((b) => b.text())).toEqual(Array(3).fill('Coefficient dans cette classe'))
    await boutons[1].trigger('click')
    expect(w.emitted('coefficient')).toEqual([[PROGRAMME[1]]])
    // La liste ne montre toujours aucun coefficient.
    expect(w.find('thead').text()).not.toMatch(/coef/i)
    expect(w.find('tbody').text()).not.toMatch(/\b4\b/)
  })

  it('hors gestion, aucune action de coefficient', () => {
    const w = mount(ClasseMatieresTab, { props: { matieres: PROGRAMME } })
    expect(w.findAll(ACTION)).toHaveLength(0)
  })
})

describe('#944 — la fenêtre dit le coefficient appliqué et d’où il vient', () => {
  it('un coefficient de classe posé : il est dit, et le champ part de lui', async () => {
    const w = await monterGestion()
    await ouvrir(w, 0)
    expect(titre()).toBe('Coefficient dans cette classe : Maths fictive')
    expect(texte('[data-test="coefficient-applique"]')).toBe('Coefficient appliqué : 4, propre à cette classe')
    expect(champ().value).toBe('4')
    expect(aide()).toContain('Vide : le coefficient de la matière s’applique (2).')
    w.unmount()
  })

  it('aucun coefficient de classe : la valeur HÉRITÉE de la matière, et un champ vide', async () => {
    const w = await monterGestion()
    await ouvrir(w, 1)
    expect(texte('[data-test="coefficient-applique"]')).toBe('Coefficient appliqué : 3, celui de la matière')
    expect(champ().value).toBe('')
    w.unmount()
  })

  it('ni la classe ni la matière n’en fixent : le neutre, 1, dit comme tel', async () => {
    const w = await monterGestion()
    await ouvrir(w, 2)
    expect(texte('[data-test="coefficient-applique"]')).toBe('Coefficient appliqué : 1, la matière n’en fixe aucun')
    w.unmount()
  })
})

describe('#944 — poser, changer ou retirer le coefficient de la classe', () => {
  it('poser 2 là où la matière donne 3 : la phrase avant confirmation, puis `coefficient` SEUL', async () => {
    const w = await monterGestion({ [LIGNE(6)]: RELUE(6, 2) })
    await ouvrir(w, 1)
    await saisir('2')
    expect(texte('[data-test="recapitulatif"]')).toBe('« SVT fictive » comptera pour 2 dans cette classe, au lieu de 3 (celui de la matière).')
    await confirmerLaFenetre()
    // L'enseignant n'est pas envoyé : il ne change pas.
    expect(ecritures()).toEqual([{ cle: LIGNE(6), corps: { coefficient: 2 } }])
    expect(w.emitted('relire')).toHaveLength(1)
    expect(dialogue()).toBeNull()
    expect(w.find('.programme-annonce').text()).toBe('« SVT fictive » : coefficient 2 dans cette classe.')
    w.unmount()
  })

  it('changer 4 en 5', async () => {
    const w = await monterGestion({ [LIGNE(5)]: RELUE(5, 5) })
    await ouvrir(w, 0)
    await saisir('5')
    expect(texte('[data-test="recapitulatif"]')).toBe('« Maths fictive » comptera pour 5 dans cette classe, au lieu de 4.')
    await confirmerLaFenetre()
    expect(ecritures()).toEqual([{ cle: LIGNE(5), corps: { coefficient: 5 } }])
    w.unmount()
  })

  it('vider le champ : la classe reprend le coefficient de la matière, `coefficient` nul', async () => {
    const w = await monterGestion({ [LIGNE(5)]: RELUE(5, null) })
    await ouvrir(w, 0)
    await saisir('')
    expect(texte('[data-test="recapitulatif"]')).toBe('« Maths fictive » reprendra dans cette classe le coefficient de la matière (2).')
    await confirmerLaFenetre()
    expect(ecritures()).toEqual([{ cle: LIGNE(5), corps: { coefficient: null } }])
    expect(w.find('.programme-annonce').text()).toBe('« Maths fictive » : le coefficient de la matière s’applique de nouveau dans cette classe.')
    w.unmount()
  })

  it('la même valeur : rien à confirmer, rien n’est écrit', async () => {
    const w = await monterGestion()
    await ouvrir(w, 0)
    await saisir('4')
    expect(document.querySelector('[data-test="recapitulatif"]')).toBeNull()
    expect(document.querySelector('[data-test="confirmer-coefficient"]').getAttribute('aria-disabled')).toBe('true')
    await confirmerLaFenetre()
    expect(ecritures()).toEqual([])
    w.unmount()
  })

  it.each(['0', '21', '2.5', 'deux'])('« %s » est refusé SOUS le champ, sans appel réseau', async (valeur) => {
    const w = await monterGestion()
    await ouvrir(w, 1)
    await saisir(valeur)
    await confirmerLaFenetre()
    expect(aide()).toContain(ERROR_MESSAGES.matiereCoefficientIllisible)
    expect(champ().getAttribute('aria-invalid')).toBe('true')
    expect(ecritures()).toEqual([])
    w.unmount()
  })

  it('« Annuler » n’écrit rien et rend le focus au bouton de la ligne', async () => {
    const w = await monterGestion()
    const bouton = await ouvrir(w, 1)
    await saisir('7')
    Array.from(dialogue().querySelectorAll('button')).find((b) => b.textContent.trim() === 'Annuler').click()
    await flushPromises()
    expect(dialogue()).toBeNull()
    expect(ecritures()).toEqual([])
    expect(document.activeElement).toBe(bouton)
    w.unmount()
  })

  it('une réponse qui ne relit pas le coefficient écrit n’est pas un succès', async () => {
    const w = await monterGestion({ [LIGNE(6)]: RELUE(6, 3) })
    await ouvrir(w, 1)
    await saisir('2')
    await confirmerLaFenetre()
    expect(dialogue()).not.toBeNull()
    expect(texte('[role="dialog"] [role="alert"]')).not.toBe('')
    w.unmount()
  })

  it('sans réponse : modification incertaine, dite, et la fiche est relue', async () => {
    const w = await monterGestion({ [LIGNE(6)]: [null] })
    await ouvrir(w, 1)
    await saisir('2')
    await confirmerLaFenetre()
    expect(texte('[role="dialog"] [role="alert"]')).toContain(ERROR_MESSAGES.programmeModificationIncertaine)
    expect(w.emitted('relire')).toHaveLength(1)
    w.unmount()
  })
})

/**
 * #660 (lms_backend#1653) : modifier une matière de l'école, et modifier ou réduire le programme d'une classe.
 *
 * Contrat : `PATCH /matieres/{matiere}` (libellé, code, description, coefficient, crédit ; un code vide part nul),
 * `PATCH /classes/{c}/matieres/{m}` (`enseignant_id`, `coefficient` de classe, nuls compris) et
 * `DELETE /classes/{c}/matieres/{m}`. Refus nommés : `subject_code_already_used` (422, sous le code) et
 * `subject_in_use_in_class` (409). Lectures : `edition` (valeurs brutes, matière locale seulement) dans
 * `/admin/matieres`, `coefficient_classe` dans le programme de la fiche de classe.
 *
 * Le VRAI client HTTP (api.js et ses intercepteurs) : seul l'adaptateur réseau est remplacé.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError } from 'axios'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/services/api'
import { endpoints } from '@/services/endpoints'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import MatiereCreation from '@/components/admin/MatiereCreation.vue'
import MatiereModification from '@/components/admin/MatiereModification.vue'
import MatieresTable from '@/components/admin/MatieresTable.vue'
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
const champ = (w, nom) => w.find(`[data-champ="${nom}"]`)
function description(w, nom) {
  const ids = (champ(w, nom).attributes('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
  return ids.map((id) => w.find(`#${id}`)).filter((e) => e.exists()).map((e) => e.text()).join(' ')
}

beforeEach(() => {
  setActivePinia(createPinia())
  adaptateurOrigine = api.defaults.adapter
  requetes = []
})
afterEach(() => {
  api.defaults.adapter = adaptateurOrigine
})

describe('#660 — les chemins', () => {
  it('ceux de la spec, sans préfixe /lms', () => {
    expect(endpoints.catalogue.matiere(7)).toBe('/matieres/7')
    expect(endpoints.catalogue.ligneProgramme(12, 7)).toBe('/classes/12/matieres/7')
  })
})

// ─────────────────────────────────────────────── Modifier une matière ───────────────────────────────────────────────

const MATIERE = {
  id: 7, nom: 'Bureautique', code: 'N/A', coefficient: 2,
  edition: { libelle: 'Bureautique', code: null, description: null, coefficient: 2, credit: 5 },
}
const MODIFIER = `patch ${endpoints.catalogue.matiere(7)}`

async function modifier(routes, saisies = {}) {
  servir(routes)
  const w = mount(MatiereModification, { props: { matiere: MATIERE } })
  for (const [nom, valeur] of Object.entries(saisies)) await champ(w, nom).setValue(valeur)
  await w.find('form').trigger('submit')
  await flushPromises()
  return w
}

describe('#660 — « Modifier » une matière (PATCH /matieres/{matiere})', () => {
  it('le formulaire part des valeurs BRUTES : un code nul reste vide, jamais « N/A »', () => {
    const w = mount(MatiereModification, { props: { matiere: MATIERE } })
    expect(champ(w, 'libelle').element.value).toBe('Bureautique')
    expect(champ(w, 'code').element.value).toBe('')
    expect(champ(w, 'credit').element.value).toBe('5')
  })

  it('envoie les cinq champs, un code vide nul, et émet la matière RELUE', async () => {
    const relue = { id: 7, libelle: 'Bureautique avancée', code: 'BUR-2', description: null, coefficient: 3, credit: 5 }
    const w = await modifier({ [MODIFIER]: [200, { success: true, data: relue }] }, { libelle: 'Bureautique avancée', coefficient: '3' })
    expect(ecritures()).toEqual([{ cle: MODIFIER, corps: { libelle: 'Bureautique avancée', code: null, description: null, coefficient: 3, credit: 5 } }])
    expect(w.emitted('modifiee')[0][0]).toEqual(relue)
  })

  it('un code déjà employé dans l’école : le motif du catalogue, SOUS le champ code', async () => {
    const refus = { success: false, message: 'Texte serveur', reason: 'subject_code_already_used', errors: { code: ['Texte serveur'] } }
    const w = await modifier({ [MODIFIER]: [422, refus] }, { code: 'BUR-1' })
    expect(description(w, 'code')).toContain(ERROR_MESSAGES.matiereCodeDejaPris)
    expect(champ(w, 'code').attributes('aria-invalid')).toBe('true')
    expect(w.find('[role="alert"]').text()).toBe('')
    expect(w.emitted('modifiee')).toBeUndefined()
  })

  it('un coefficient illisible est refusé SANS appel réseau', async () => {
    const w = await modifier({}, { coefficient: '21' })
    expect(ecritures()).toEqual([])
    expect(description(w, 'coefficient')).toContain(ERROR_MESSAGES.matiereCoefficientIllisible)
  })

  it('sans réponse : modification incertaine, dite, et la liste doit être relue', async () => {
    const w = await modifier({ [MODIFIER]: [null] })
    expect(w.find('[role="alert"]').text()).toContain(ERROR_MESSAGES.matiereModificationIncertaine)
    expect(w.emitted('incertaine')).toHaveLength(1)
  })

  it('la création range aussi le code déjà employé sous son champ', async () => {
    servir({ [`post ${endpoints.catalogue.matieres}`]: [422, { success: false, message: 'x', reason: 'subject_code_already_used', errors: { code: ['x'] } }] })
    const w = mount(MatiereCreation)
    await champ(w, 'libelle').setValue('Doublon')
    await champ(w, 'code').setValue('BUR-1')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(description(w, 'code')).toContain(ERROR_MESSAGES.matiereCodeDejaPris)
  })
})

describe('#660 — le tableau des matières', () => {
  it('« Modifier » seulement sur une matière qui porte `edition`, et seulement pour qui gère le catalogue', async () => {
    const miroir = { id: 8, nom: 'Physique KLASSCI', coefficient: 1 }
    const gere = mount(MatieresTable, { props: { matieres: [MATIERE, miroir], modifiable: true } })
    const boutons = gere.findAll('button').filter((b) => b.text() === 'Modifier')
    expect(boutons).toHaveLength(1)
    expect(boutons[0].attributes('aria-label')).toBe('Modifier la matière Bureautique')
    await boutons[0].trigger('click')
    expect(gere.emitted('modifier')[0][0]).toEqual(MATIERE)

    const lecteur = mount(MatieresTable, { props: { matieres: [MATIERE], modifiable: false } })
    expect(lecteur.findAll('button').filter((b) => b.text() === 'Modifier')).toHaveLength(0)
  })
})

// ─────────────────────────────────────────────── Le programme d'une classe ───────────────────────────────────────────────
// #870 (recette du 22/12, ENS10 à ENS12) : les actions sur la LIGNE, chacune en fenêtre, confirmée ; le coefficient de
// classe n'est plus affiché, mais un changement d'enseignant le garde tel quel.

const PROGRAMME = [
  { id: 5, nom: 'Maths fictive', coefficient: 2, coefficient_classe: 4, enseignants: [{ id: 31, nom: 'Awa Fictive' }] },
  { id: 6, nom: 'SVT fictive', coefficient: 3, coefficient_classe: null, enseignants: [] },
]
const ENSEIGNANTS = { success: true, data: [{ id: 31, nom: 'Awa Fictive' }, { id: 32, nom: 'Issa Fictif' }] }
const LIGNE = (m) => `patch ${endpoints.catalogue.ligneProgramme(12, m)}`
const RETIRER = `delete ${endpoints.catalogue.ligneProgramme(12, 5)}`
const ACTIONS = { changer: '[data-test="changer-enseignant"]', retirer: '[data-test="retirer-de-la-classe"]' }

async function monterGestion(routes = {}) {
  servir({ [`get ${endpoints.lms.enseignants}`]: [200, ENSEIGNANTS], ...routes })
  const w = mount(ProgrammeGestion, { props: { classeId: 12, programme: PROGRAMME }, attachTo: document.body })
  await flushPromises()
  return w
}
const dialogue = () => document.querySelector('[role="dialog"]')
const titre = () => document.getElementById(dialogue()?.getAttribute('aria-labelledby'))?.textContent
async function cliquer(el) {
  el.click()
  await flushPromises()
}
async function ouvrir(w, action, ligne) {
  const bouton = w.findAll(ACTIONS[action])[ligne].element
  bouton.focus()
  await cliquer(bouton)
  return bouton
}
async function choisir(valeur) {
  const choix = document.querySelector('[data-champ="nouvel-enseignant"]')
  choix.value = valeur
  choix.dispatchEvent(new Event('change'))
  await flushPromises()
}
const recap = () => document.querySelector('[data-test="recapitulatif"]')?.textContent.trim() ?? ''
async function confirmerLaFenetre() {
  dialogue().querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
  await flushPromises()
}

afterEach(() => {
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('#870 — « Matières (N) » et « Ajouter des matières »', () => {
  it('le titre compte les lignes ; le bouton ouvre la fenêtre d’ajout', async () => {
    servir({ [`get ${endpoints.lms.enseignants}`]: [200, ENSEIGNANTS], [`get ${endpoints.admin.matieres}`]: [200, { success: true, data: { matieres: [] } }] })
    const w = mount(ProgrammeGestion, { props: { classeId: 12, programme: PROGRAMME }, attachTo: document.body, global: { stubs: { RouterLink: true } } })
    await flushPromises()
    expect(w.find('.programme-titre').text()).toBe('Matières (2)')
    await cliquer(w.find('[data-test="ajouter-matieres"]').element)
    expect(titre()).toBe('Ajouter des matières')
    await cliquer(document.querySelector('[data-test="fermer-ajout"]'))
    expect(dialogue()).toBe(null)
    expect(document.activeElement).toBe(w.find('[data-test="ajouter-matieres"]').element)
    w.unmount()
  })
})

describe('#870 — ENS10 : « Changer d’enseignant », l’ancien et le nouveau nom avant confirmation', () => {
  it('Awa → Issa : la phrase nomme les deux ; le PATCH garde le coefficient de classe', async () => {
    const w = await monterGestion({ [LIGNE(5)]: [200, { success: true, data: { classe_id: 12, matiere_id: 5, enseignant_id: 32, coefficient: 4 } }] })
    await ouvrir(w, 'changer', 0)
    expect(titre()).toBe('Changer d’enseignant : Maths fictive')
    expect(document.querySelector('[data-test="enseignant-actuel"]').textContent).toBe('Enseignant actuel : Awa Fictive')
    const offerts = [...document.querySelectorAll('[data-champ="nouvel-enseignant"] option:not([disabled])')].map((o) => o.textContent)
    expect(offerts).toEqual(['Issa Fictif', 'Sans enseignant'])
    await choisir('32')
    expect(recap()).toBe('Awa Fictive sera remplacé par Issa Fictif pour « Maths fictive » dans cette classe.')
    await confirmerLaFenetre()
    expect(ecritures()).toEqual([{ cle: LIGNE(5), corps: { enseignant_id: 32, coefficient: 4 } }])
    expect(w.emitted('relire')).toHaveLength(1)
    expect(dialogue()).toBe(null)
    expect(w.find('[role="status"]').text()).toBe('« Maths fictive » : désormais assurée par Issa Fictif.')
    w.unmount()
  })

  it('sans enseignant au départ : « Awa Fictive assurera … » ; un coefficient de classe nul reste nul', async () => {
    const w = await monterGestion({ [LIGNE(6)]: [200, { success: true, data: { classe_id: 12, matiere_id: 6, enseignant_id: 31, coefficient: null } }] })
    await ouvrir(w, 'changer', 1)
    expect(document.querySelector('[data-test="enseignant-actuel"]').textContent).toBe('Enseignant actuel : aucun')
    await choisir('31')
    expect(recap()).toBe('Awa Fictive assurera « SVT fictive » dans cette classe.')
    await confirmerLaFenetre()
    expect(ecritures()).toEqual([{ cle: LIGNE(6), corps: { enseignant_id: 31, coefficient: null } }])
    w.unmount()
  })

  it('« Sans enseignant » : la phrase le dit, `enseignant_id` nul', async () => {
    const w = await monterGestion({ [LIGNE(5)]: [200, { success: true, data: { classe_id: 12, matiere_id: 5, enseignant_id: null, coefficient: 4 } }] })
    await ouvrir(w, 'changer', 0)
    await choisir('sans')
    expect(recap()).toBe('Awa Fictive n’assurera plus « Maths fictive » dans cette classe, qui restera sans enseignant.')
    await confirmerLaFenetre()
    expect(ecritures()[0].corps).toEqual({ enseignant_id: null, coefficient: 4 })
    w.unmount()
  })

  it('rien de choisi : rien ne part ; « Annuler » ferme et rend le focus à la ligne', async () => {
    const w = await monterGestion()
    const bouton = await ouvrir(w, 'changer', 0)
    expect(document.querySelector('[data-test="confirmer-changement"]').getAttribute('aria-disabled')).toBe('true')
    await confirmerLaFenetre()
    expect(ecritures()).toEqual([])
    await cliquer([...dialogue().querySelectorAll('button')].find((b) => b.textContent === 'Annuler'))
    expect(dialogue()).toBe(null)
    expect(document.activeElement).toBe(bouton)
    w.unmount()
  })

  it('sans réponse : incertain, dit dans la fenêtre, la fiche est relue', async () => {
    const w = await monterGestion({ [LIGNE(5)]: [null] })
    await ouvrir(w, 'changer', 0)
    await choisir('32')
    await confirmerLaFenetre()
    expect(dialogue().querySelector('[role="alert"]').textContent).toContain(ERROR_MESSAGES.programmeModificationIncertaine)
    expect(w.emitted('relire')).toHaveLength(1)
    w.unmount()
  })
})

describe('#870 — ENS11 : « Retirer de cette classe », les effets avant validation', () => {
  it('la fenêtre dit les effets ; le focus va sur « Annuler » ; confirmer envoie DELETE', async () => {
    const w = await monterGestion({ [RETIRER]: [200, { success: true, data: null, message: 'ok' }] })
    await ouvrir(w, 'retirer', 0)
    expect(titre()).toBe('Retirer de cette classe : Maths fictive')
    const effets = document.querySelector('[data-test="effets-du-retrait"]').textContent.replace(/\s+/g, ' ')
    expect(effets).toContain('la matière reste dans l’école')
    expect(effets).toContain('Aucune séance ni aucune note n’est effacée')
    expect(document.activeElement.textContent).toBe('Annuler')
    await confirmerLaFenetre()
    expect(ecritures()).toEqual([{ cle: RETIRER, corps: undefined }])
    expect(w.emitted('relire')).toHaveLength(1)
    expect(dialogue()).toBe(null)
    w.unmount()
  })

  it('une matière employée dans la classe (409) : le motif du catalogue, la fenêtre reste, rien n’est relu', async () => {
    const w = await monterGestion({ [RETIRER]: [409, { success: false, message: 'Texte serveur, jamais affiché', reason: 'subject_in_use_in_class' }] })
    await ouvrir(w, 'retirer', 0)
    await confirmerLaFenetre()
    expect(dialogue().querySelector('[role="alert"]').textContent).toBe(ERROR_MESSAGES.programmeMatiereEmployee)
    expect(w.emitted('relire')).toBeUndefined()
    w.unmount()
  })
})

describe('#870 — ENS12 : l’onglet Matières de la fiche', () => {
  it('le coefficient n’est plus affiché, ni celui de la classe ni celui de la matière', () => {
    const w = mount(ClasseMatieresTab, { props: { matieres: PROGRAMME } })
    expect(w.findAll('th').map((th) => th.text())).not.toContain('Coefficient')
    expect(w.text()).not.toContain('propre à la classe')
  })
})

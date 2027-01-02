/**
 * #865 T53 (recette du 22/12, décision du user du 01/01/2027) — le sélecteur d'indicatif du téléphone de
 * /ouvrir-une-ecole : le composant IndicatifPays (bouton « +225 », liste de TOUS les pays avec sa recherche, au
 * clavier comme à la souris) puis la page entière (ce qui part au serveur). Textes attendus écrits EN CLAIR.
 */
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const submitSchoolRequest = vi.fn()
vi.mock('@/services/schoolRegistration', () => ({
  submitSchoolRequest: (...a) => submitSchoolRequest(...a),
}))
vi.mock('@/services/api', () => ({
  auth: { getUser: () => null, isAuthenticated: () => false },
}))

import IndicatifPays from '@/components/ouvrirEcole/IndicatifPays.vue'
import SchoolRequest from '@/views/SchoolRequest.vue'

const ID = 'telephone_demandeur-indicatif'
const VALIDE = Object.freeze({
  nom_demandeur: 'Awa Koné',
  email_demandeur: 'direction@monecole.ci',
  nom_ecole: "Institut Supérieur d'Abidjan",
  usage_prevu: 'BTS informatique, deux classes de première année',
})

beforeEach(() => {
  submitSchoolRequest.mockReset()
  document.body.innerHTML = ''
})

function monterIndicatif(modelValue = 'CI') {
  const w = mount(IndicatifPays, {
    attachTo: document.body,
    props: { id: ID, modelValue, 'onUpdate:modelValue': (v) => w.setProps({ modelValue: v }) },
  })
  return w
}
const bouton = (w) => w.find(`#${ID}`)
const recherche = (w) => w.find(`#${ID}-recherche`)
const options = (w) => w.findAll('[role="option"]')
const texteOption = (o) => o.findAll('span').map((s) => s.text()).join(' ')

describe('#865 T53 — le bouton', () => {
  it('« +225 » par défaut, nommé par son pays, fermé, annoncé comme une liste', () => {
    const w = monterIndicatif()
    expect(bouton(w).text()).toBe('+225')
    expect(bouton(w).attributes('aria-label')).toBe('Indicatif du pays : Côte d’Ivoire (+225)')
    expect(bouton(w).attributes('aria-haspopup')).toBe('listbox')
    expect(bouton(w).attributes('aria-expanded')).toBe('false')
    expect(bouton(w).attributes('type')).toBe('button')
    expect(w.find('[role="listbox"]').exists()).toBe(false)
    w.unmount()
  })
})

describe('#865 T53 — la liste et sa recherche', () => {
  it('ouverte : tous les pays, la recherche au focus, reliée à la liste, le pays choisi actif', async () => {
    const w = monterIndicatif()
    await bouton(w).trigger('click')
    await nextTick()
    expect(bouton(w).attributes('aria-expanded')).toBe('true')
    expect(options(w).length).toBeGreaterThanOrEqual(240)
    expect(document.activeElement).toBe(recherche(w).element)
    expect(recherche(w).attributes('role')).toBe('combobox')
    expect(recherche(w).attributes('aria-controls')).toBe(`${ID}-liste`)
    expect(recherche(w).attributes('aria-label')).toBe('Rechercher un pays ou un indicatif')
    expect(recherche(w).attributes('aria-activedescendant')).toBe(`${ID}-CI`)
    expect(w.find(`#${ID}-CI`).attributes('aria-selected')).toBe('true')
    expect(texteOption(w.find(`#${ID}-CI`))).toBe('Côte d’Ivoire +225')
    w.unmount()
  })

  it('« burk » ne laisse que le Burkina Faso ; « 226 » aussi ; rien : un message, aucune option', async () => {
    const w = monterIndicatif()
    await bouton(w).trigger('click')
    await recherche(w).setValue('burk')
    expect(options(w).map(texteOption)).toEqual(['Burkina Faso +226'])
    expect(recherche(w).attributes('aria-activedescendant')).toBe(`${ID}-BF`)
    await recherche(w).setValue('+226')
    expect(options(w).map(texteOption)).toEqual(['Burkina Faso +226'])
    await recherche(w).setValue('zzzz')
    expect(options(w)).toHaveLength(0)
    expect(w.find('[role="status"]').text()).toBe('Aucun pays ne correspond.')
    expect(recherche(w).attributes('aria-activedescendant')).toBeUndefined()
    w.unmount()
  })

  it('au clavier : flèches, Entrée choisit sans envoyer de formulaire, le focus revient au bouton', async () => {
    const w = monterIndicatif()
    await bouton(w).trigger('click')
    await recherche(w).setValue('bur')
    const trouves = options(w).map((o) => o.attributes('id'))
    expect(trouves.length).toBeGreaterThan(1)
    await recherche(w).trigger('keydown', { key: 'ArrowDown' })
    expect(recherche(w).attributes('aria-activedescendant')).toBe(trouves[1])
    await recherche(w).trigger('keydown', { key: 'ArrowUp' })
    await recherche(w).trigger('keydown', { key: 'ArrowUp' })
    expect(recherche(w).attributes('aria-activedescendant')).toBe(trouves[0])
    const entree = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true })
    recherche(w).element.dispatchEvent(entree)
    await nextTick()
    expect(entree.defaultPrevented).toBe(true)
    expect(w.emitted('update:modelValue').at(-1)).toEqual([trouves[0].replace(`${ID}-`, '')])
    expect(w.find('[role="listbox"]').exists()).toBe(false)
    expect(document.activeElement).toBe(bouton(w).element)
    w.unmount()
  })

  it('Échap ferme sans rien changer et rend le focus ; la flèche bas sur le bouton ouvre', async () => {
    const w = monterIndicatif()
    await bouton(w).trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(w.find('[role="listbox"]').exists()).toBe(true)
    await recherche(w).setValue('burk')
    await recherche(w).trigger('keydown', { key: 'Escape' })
    expect(w.find('[role="listbox"]').exists()).toBe(false)
    expect(w.emitted('update:modelValue')).toBeUndefined()
    expect(document.activeElement).toBe(bouton(w).element)
    expect(bouton(w).text()).toBe('+225')
    w.unmount()
  })

  // Défaut vu sur la capture 1920 du 01/01 : le bouton près du bas de la fenêtre, la liste sortait de l'écran.
  it('la liste s’ouvre vers le haut quand la place manque en bas, vers le bas sinon', async () => {
    const w = monterIndicatif()
    const rect = (top) => ({ top, bottom: top + 46, left: 0, right: 80, width: 80, height: 46, x: 0, y: top })
    const mesure = vi.spyOn(bouton(w).element, 'getBoundingClientRect').mockReturnValue(rect(window.innerHeight - 100))
    await bouton(w).trigger('click')
    await nextTick()
    expect(w.find(`#${ID}-liste`).element.parentElement.classList.contains('bottom-full')).toBe(true)
    await recherche(w).trigger('keydown', { key: 'Escape' })
    mesure.mockReturnValue(rect(100))
    await bouton(w).trigger('click')
    await nextTick()
    expect(w.find(`#${ID}-liste`).element.parentElement.classList.contains('top-full')).toBe(true)
    w.unmount()
  })

  it('à la souris : un clic choisit ; un clic ailleurs ferme', async () => {
    const w = monterIndicatif()
    await bouton(w).trigger('click')
    await recherche(w).setValue('burk')
    await options(w)[0].trigger('click')
    await nextTick()
    expect(w.emitted('update:modelValue').at(-1)).toEqual(['BF'])
    expect(bouton(w).text()).toBe('+226')
    expect(bouton(w).attributes('aria-label')).toBe('Indicatif du pays : Burkina Faso (+226)')
    await bouton(w).trigger('click')
    await nextTick()
    const ailleurs = document.createElement('p')
    document.body.appendChild(ailleurs)
    ailleurs.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await nextTick()
    expect(w.find('[role="listbox"]').exists()).toBe(false)
    expect(w.emitted('update:modelValue')).toHaveLength(1)
    w.unmount()
  })
})

describe('#865 T53 — la page : ce qui part au serveur', () => {
  const RouterLinkStub = { props: ['to'], template: '<a :href="to"><slot /></a>' }
  const monter = () => mount(SchoolRequest, { attachTo: document.body, global: { stubs: { 'router-link': RouterLinkStub, RouterLink: RouterLinkStub } } })
  async function remplir(w, telephone) {
    for (const [cle, valeur] of Object.entries(VALIDE)) await w.find(`#${cle}`).setValue(valeur)
    // #865 E01 : le type d'établissement, exigé, se choisit par un bouton radio.
    await w.find('input[type="radio"][name="type_etablissement"][value="lycee_ou_college"]').setValue(true)
    await w.findAll('button').find((b) => b.attributes('aria-expanded') && b.attributes('aria-controls') === 'demande-facultatifs').trigger('click')
    await w.find('#telephone_demandeur').setValue(telephone)
  }
  // Une 422 simulée garde le formulaire à l'écran : plusieurs envois se relisent sur la même page.
  async function envoyer(w) {
    submitSchoolRequest.mockRejectedValue({ response: { status: 422 }, fieldErrors: { nom_ecole: ['Réponse simulée.'] } })
    await w.find('form').trigger('submit')
    await flushPromises()
    return submitSchoolRequest.mock.calls.at(-1)?.[0]
  }

  it('l’indicatif est rangé à côté du téléphone, dans la partie facultative ; « +225 » part devant le numéro', async () => {
    const w = monter()
    // L'exemple du champ ne porte plus d'indicatif : le bouton le dit déjà (défaut vu sur les captures du 01/01).
    expect(w.find('#telephone_demandeur').attributes('placeholder')).toBe('07 00 00 00 00')
    await remplir(w, '07 00 00 00 00')
    expect(w.find('#demande-facultatifs').find(`#${ID}`).text()).toBe('+225')
    const charge = await envoyer(w)
    expect(charge.telephone_demandeur).toBe('+225 07 00 00 00 00')
    expect(charge).not.toHaveProperty('pays_telephone')
    w.unmount()
  })

  it('le pays choisi part devant le numéro', async () => {
    const w = monter()
    await remplir(w, '70 00 00 00')
    await w.find(`#${ID}`).trigger('click')
    await w.find(`#${ID}-recherche`).setValue('burk')
    await w.find(`#${ID}-recherche`).trigger('keydown', { key: 'Enter' })
    expect((await envoyer(w)).telephone_demandeur).toBe('+226 70 00 00 00')
    w.unmount()
  })

  it('un préfixe saisi n’est pas doublé ; un autre indicatif saisi est gardé, et le bouton le suit', async () => {
    const w = monter()
    await remplir(w, '00225 07 00 00 00 00')
    expect((await envoyer(w)).telephone_demandeur).toBe('+225 07 00 00 00 00')
    await w.find('#telephone_demandeur').setValue('+33 6 12 34 56 78')
    expect(w.find(`#${ID}`).text()).toBe('+33')
    expect((await envoyer(w)).telephone_demandeur).toBe('+33 6 12 34 56 78')
    w.unmount()
  })

  it('choisir un pays remplace l’indicatif déjà saisi dans le numéro', async () => {
    const w = monter()
    await remplir(w, '+33 6 12 34 56 78')
    await w.find(`#${ID}`).trigger('click')
    await w.find(`#${ID}-recherche`).setValue('burk')
    await w.find(`#${ID}-recherche`).trigger('keydown', { key: 'Enter' })
    expect(w.find('#telephone_demandeur').element.value).toBe('+226 6 12 34 56 78')
    expect((await envoyer(w)).telephone_demandeur).toBe('+226 6 12 34 56 78')
    w.unmount()
  })

  it('trop long, indicatif compris : accusé, rien ne part', async () => {
    const w = monter()
    await remplir(w, '0'.repeat(36))
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(submitSchoolRequest).not.toHaveBeenCalled()
    expect(w.find('#telephone_demandeur').attributes('aria-invalid')).toBe('true')
    expect(w.find('#telephone_demandeur-erreur').text()).toBe('40 caractères au plus, indicatif compris.')
    w.unmount()
  })
})

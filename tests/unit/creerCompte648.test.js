/**
 * #648 : l'admin d'une école autonome crée un compte (enseignant, élève, coordinateur) à l'écran, `POST /users`.
 * #788 : personne ne choisit le mot de passe d'autrui ; le compte s'active par un lien envoyé par courriel.
 *
 * Contrat lu sur lms (AdminController::createUser, CreateUserRequest, AssignableRole ; lms#1883, PR #1894) :
 *   - corps : `name` (exigé, 255 au plus), `email` (exigé, unique DANS l'établissement), `role` (exigé, STRICTEMENT
 *     inférieur au rôle de l'acteur : etudiant 1 < enseignant 2 < coordinateur 3 < admin 4). `password` et
 *     `password_confirmation` sont REFUSÉS (422) ;
 *   - mode d'accès : le compte naît en attente et reçoit un lien d'activation ;
 *   - 201 `{ data: compte }` avec `activation_envoyee_a` (l'adresse, ou `null` si rien ne part), `activation_envoi` et,
 *     si rien ne part, le lien de SECOURS `activation_url` (réservé à l'administration) ; 422 par champ ; 403 motivé.
 * Le formulaire vit sur `/admin/users`, ouvert par la capacité `peutInscrireLocalement` (école autonome) ; fermé en
 * école KLASSCI, dont les comptes viennent de KLASSCI. Ici le VRAI client HTTP : seul l'adaptateur réseau change.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AxiosError } from 'axios'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/services/api'
import { REASONS } from '@/services/refusalReasons'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { useAuthStore } from '@/stores/auth'
import { rolesAttribuables } from '@/utils/rolesAttribuables'
import CompteCreation from '@/components/admin/CompteCreation.vue'

let adaptateurOrigine
let requetes

function repondre(status, data) {
  api.defaults.adapter = async (config) => {
    requetes.push({ method: config.method, url: config.url, corps: config.data === undefined ? undefined : JSON.parse(config.data) })
    if (status === null) throw new AxiosError('timeout of 15000ms exceeded', AxiosError.ECONNABORTED, config)
    const response = { status, statusText: '', data: JSON.stringify(data), headers: { 'content-type': 'application/json' }, config }
    if (status >= 200 && status < 300) return response
    throw new AxiosError(`HTTP ${status}`, AxiosError.ERR_BAD_REQUEST, config, {}, response)
  }
}

const ACTIVATION = { activation_en_attente: true, activation_envoi: { etat: 'en_file', le: '2026-12-13T10:00:00Z' } }
const CREE = { success: true, data: {
  id: 31, name: 'Awa Fictive', email: 'awa@ecole.test', role: 'enseignant',
  ...ACTIVATION, activation_envoyee_a: 'awa@ecole.test', activation_url: null,
} }
const SECOURS = 'https://lms.test/activation/jeton-de-secours'
const SAISIE = { nom: 'Awa Fictive', courriel: 'awa@ecole.test', role: 'enseignant' }
const champ = (w, nom) => w.find(`[data-champ="${nom}"]`)
// #787 : un enseignant créé reçoit l'étape suivante, un lien du routeur (remplacé ici par sa doublure).
const AVEC_LIEN = { global: { stubs: { RouterLink: RouterLinkStub } } }

async function remplirEtCreer(valeurs = SAISIE) {
  const w = mount(CompteCreation, AVEC_LIEN)
  for (const [nom, valeur] of Object.entries(valeurs)) await champ(w, nom).setValue(valeur)
  await w.find('form').trigger('submit')
  await flushPromises()
  return w
}

/** Le texte de l'élément qui décrit un champ (aria-describedby), ou ''. */
function description(w, nom) {
  const ids = (champ(w, nom).attributes('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
  return ids.map((id) => w.find(`#${id}`)).filter((e) => e.exists()).map((e) => e.text()).join(' ')
}

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().user = { id: 1, name: 'Admin fictif', role: 'admin' }
  adaptateurOrigine = api.defaults.adapter
  requetes = []
})

afterEach(() => {
  api.defaults.adapter = adaptateurOrigine
})

describe('#648 — les rôles offerts : strictement inférieurs à celui de l’acteur (miroir d’AssignableRole)', () => {
  it('admin (et superAdmin d’établissement) : coordinateur, enseignant, élève', () => {
    expect(rolesAttribuables('admin')).toEqual(['coordinateur', 'enseignant', 'etudiant'])
    expect(rolesAttribuables('superAdmin')).toEqual(['coordinateur', 'enseignant', 'etudiant'])
  })

  it('coordinateur : enseignant, élève ; enseignant, élève, inconnu : aucun', () => {
    expect(rolesAttribuables('coordinateur')).toEqual(['enseignant', 'etudiant'])
    for (const r of ['enseignant', 'etudiant', 'supradmin', null, 'xyz']) expect(rolesAttribuables(r)).toEqual([])
  })

  it('le sélecteur du formulaire offre ces rôles, avec leur nom affiché', () => {
    const w = mount(CompteCreation, AVEC_LIEN)
    const options = champ(w, 'role').findAll('option').filter((o) => o.attributes('value'))
    expect(options.map((o) => [o.attributes('value'), o.text()])).toEqual([
      ['coordinateur', 'Coordinateur'], ['enseignant', 'Enseignant'], ['etudiant', 'Étudiant'],
    ])
  })
})

describe('#648 — contrôle local, sans appel réseau', () => {
  it.each([
    ['nom', { ...SAISIE, nom: '  ' }, ERROR_MESSAGES.compteNomRequis],
    ['courriel', { ...SAISIE, courriel: '' }, ERROR_MESSAGES.compteCourrielRequis],
    ['role', { ...SAISIE, role: '' }, ERROR_MESSAGES.compteRoleRequis],
  ])('%s fautif : le texte du catalogue sous le champ, aucune requête', async (nom, valeurs, texte) => {
    repondre(201, CREE)
    const w = await remplirEtCreer(valeurs)
    expect(requetes).toEqual([])
    expect(description(w, nom)).toContain(texte)
    expect(champ(w, nom).attributes('aria-invalid')).toBe('true')
  })
})

describe('#788 — aucun mot de passe choisi pour autrui', () => {
  it('le formulaire n’a AUCUN champ de mot de passe, et son aide dit que le lien part par e-mail (#869)', () => {
    const w = mount(CompteCreation, AVEC_LIEN)
    expect(w.findAll('input[type="password"]')).toHaveLength(0)
    expect(w.findAll('[data-champ]').map((c) => c.attributes('data-champ'))).toEqual(['nom', 'courriel', 'role'])
    expect(w.text()).toContain('reçoit par e-mail une invitation : un lien pour activer son compte')
    expect(w.text()).not.toContain('mot de passe initial')
  })
})

describe('#648 — POST /users', () => {
  it('201 : le corps EXACT du contrat (sans mot de passe), l’annonce NOMME l’adresse, la saisie vidée, `cree` émis', async () => {
    repondre(201, CREE)
    const w = await remplirEtCreer()
    expect(requetes).toEqual([{ method: 'post', url: '/users', corps: { name: 'Awa Fictive', email: 'awa@ecole.test', role: 'enseignant' } }])
    const annonce = w.find('[role="status"]').text()
    expect(annonce).toContain('Awa Fictive')
    expect(annonce).toContain('Enseignant')
    expect(annonce).toContain('Un lien d\'activation est envoyé à awa@ecole.test')
    expect(w.find('[data-champ="lien-secours"]').exists()).toBe(false)
    for (const nom of ['nom', 'courriel']) expect(champ(w, nom).element.value).toBe('')
    expect(w.emitted('cree')).toEqual([[CREE.data]])
  })

  it('201 sans courriel parti, avec le lien de SECOURS : l’annonce le dit, et le lien est montré pour être transmis', async () => {
    repondre(201, { success: true, data: { ...CREE.data, activation_envoyee_a: null, activation_url: SECOURS } })
    const w = await remplirEtCreer()
    expect(w.find('[role="status"]').text()).toContain('Aucun courriel ne part : transmettez-lui le lien d\'activation ci-dessous.')
    expect(w.find('[data-champ="lien-secours"]').element.value).toBe(SECOURS)
  })

  it('201 sans courriel parti ni lien de secours (acteur sans le droit) : rien n’est inventé', async () => {
    repondre(201, { success: true, data: { ...CREE.data, activation_envoyee_a: null, activation_url: null } })
    const w = await remplirEtCreer()
    expect(w.find('[role="status"]').text()).toContain('un administrateur peut lui transmettre son lien d\'activation')
    expect(w.find('[data-champ="lien-secours"]').exists()).toBe(false)
  })

  it('un lien de secours est EFFACÉ par la création suivante', async () => {
    repondre(201, { success: true, data: { ...CREE.data, activation_envoyee_a: null, activation_url: SECOURS } })
    const w = await remplirEtCreer()
    repondre(201, CREE)
    for (const [nom, valeur] of Object.entries(SAISIE)) await champ(w, nom).setValue(valeur)
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.find('[data-champ="lien-secours"]').exists()).toBe(false)
  })

  it('422 sur `email` : le texte sous le champ du courriel, relié (aria-describedby) ; la saisie GARDÉE', async () => {
    repondre(422, { success: false, message: 'Erreur de validation', errors: { email: ['Un compte existe déjà avec cette adresse.'] } })
    const w = await remplirEtCreer()
    expect(description(w, 'courriel')).toContain('Un compte existe déjà avec cette adresse.')
    expect(champ(w, 'courriel').attributes('aria-invalid')).toBe('true')
    expect(champ(w, 'nom').element.value).toBe('Awa Fictive')
    expect(w.emitted('cree')).toBeUndefined()
  })

  it('422 sur `name` et `role` : chacun sous SON champ', async () => {
    repondre(422, { success: false, errors: { name: ['Nom trop long.'], role: ['Rôle refusé.'] } })
    const w = await remplirEtCreer()
    expect(description(w, 'nom')).toContain('Nom trop long.')
    expect(description(w, 'role')).toContain('Rôle refusé.')
  })

  it('422 sur un champ absent de l’écran : le message général', async () => {
    repondre(422, { success: false, errors: { klassci_id: ['Doit être un entier.'] } })
    const w = await remplirEtCreer()
    expect(w.find('[role="alert"]').text()).toContain('Doit être un entier.')
  })

  it('403 `no_institution` (le refus réel de createUser) : le texte du CATALOGUE, jamais celui du serveur ; rien n’est émis', async () => {
    expect(REASONS.no_institution).toBeDefined()
    repondre(403, { success: false, message: 'Texte serveur, jamais affiché', reason: 'no_institution' })
    const w = await remplirEtCreer()
    expect(w.find('[role="alert"]').text()).not.toContain('Texte serveur, jamais affiché')
    expect(w.find('[role="alert"]').text()).toContain(ERROR_MESSAGES[REASONS.no_institution.categorie])
    expect(w.emitted('cree')).toBeUndefined()
    expect(w.emitted('incertain')).toBeUndefined()
  })

  it.each([[null], [500]])('sans réponse / %s : création INCERTAINE, dite, et la liste est relue (`incertain`)', async (statut) => {
    repondre(statut, { success: false })
    const w = await remplirEtCreer()
    expect(w.find('[role="alert"]').text()).toContain(ERROR_MESSAGES.compteCreationIncertaine)
    expect(w.emitted('incertain')).toHaveLength(1)
  })

  it('un second envoi pendant le premier est ignoré (un seul POST)', async () => {
    let liberer
    api.defaults.adapter = (config) => {
      requetes.push(config.url)
      return new Promise((r) => { liberer = () => r({ status: 201, statusText: '', data: JSON.stringify(CREE), headers: { 'content-type': 'application/json' }, config }) })
    }
    const w = mount(CompteCreation, AVEC_LIEN)
    for (const [nom, valeur] of Object.entries(SAISIE)) await champ(w, nom).setValue(valeur)
    await w.find('form').trigger('submit')
    await w.find('form').trigger('submit')
    liberer()
    await flushPromises()
    expect(requetes).toEqual(['/users'])
  })
})

/**
 * #788 (lms#1883, PR #1894) : un compte créé par l'école s'active par un LIEN ; personne ne choisit le mot de passe
 * d'autrui. Ce fichier couvre ce que l'administration voit et fait APRÈS la création :
 *   - le statut d'activation de chaque ligne (`activation_en_attente` de `GET /admin/users`), « — » quand il n'est pas
 *     mesuré, jamais « Actif » par défaut ;
 *   - « Renvoyer le lien d'activation » (`POST /users/{id}/activation-link`), offert au seul compte en attente : 409
 *     `account_already_active`, 429 `activation_link_recently_sent`, lien de SECOURS quand rien ne part ;
 *   - l'aperçu du lien (`POST /activation/apercu`) : le jeton part dans le CORPS, jamais dans l'URL ;
 *   - le rapport d'import compte les liens envoyés (`counts.liens`).
 * Ici le VRAI client HTTP : seul l'adaptateur réseau change.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AxiosError } from 'axios'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/services/api'
import { apercuDActivation } from '@/services/activation'
import { REASONS } from '@/services/refusalReasons'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { useAuthStore } from '@/stores/auth'
import { ESPACES, buildUserRows } from '@/utils/adminUsersRows'
import CompteActions from '@/components/admin/CompteActions.vue'
import UsersTable from '@/components/admin/UsersTable.vue'
import ImportJobReport from '@/components/import/ImportJobReport.vue'

let adaptateurOrigine
let requetes

/** Une réponse par appel, dans l'ordre ; `null` : pas de réponse (délai dépassé). */
function repondre(...reponses) {
  api.defaults.adapter = async (config) => {
    requetes.push({ method: config.method, url: config.url, corps: config.data === undefined ? undefined : JSON.parse(config.data) })
    const [status, data] = reponses.length > 1 ? reponses.shift() : reponses[0]
    if (status === null) throw new AxiosError('timeout of 15000ms exceeded', AxiosError.ECONNABORTED, config)
    const response = { status, statusText: '', data: JSON.stringify(data), headers: { 'content-type': 'application/json' }, config }
    if (status >= 200 && status < 300) return response
    throw new AxiosError(`HTTP ${status}`, AxiosError.ERR_BAD_REQUEST, config, {}, response)
  }
}

const EN_ATTENTE = Object.freeze({
  _uid: 'ens-101', lms_id: 101, klassci_id: null, name: 'Bruno Fictif', email: 'bruno@ecole.test',
  role: 'enseignant', role_brut: 'enseignant', classe_nom: null, activation_en_attente: true,
})
const SECOURS = 'https://lms.test/activation/jeton-de-secours'
const RENVOYE = (extra = {}) => ({ success: true, message: 'Nouveau lien', data: {
  activation_en_attente: true, activation_envoyee_a: 'bruno@ecole.test', activation_envoi: { etat: 'en_file', le: null }, activation_url: null, ...extra,
} })

function connecter(role, { id = 1 } = {}) {
  const auth = useAuthStore()
  auth.user = { id, name: 'Acteur fictif', role }
  auth.meta = { peut_inscrire_localement: true }
}

const actions = (w) => w.findAll('[data-action]').map((b) => b.attributes('data-action'))

async function renvoyer(ligne = EN_ATTENTE) {
  const w = mount(CompteActions, { props: { ligne } })
  await w.find('[data-action="renvoyer-lien"]').trigger('click')
  await w.find('[data-confirmer="renvoyer-lien"]').trigger('click')
  await flushPromises()
  return w
}

beforeEach(() => {
  setActivePinia(createPinia())
  adaptateurOrigine = api.defaults.adapter
  requetes = []
})

afterEach(() => {
  api.defaults.adapter = adaptateurOrigine
})

describe('#788 — « Renvoyer le lien d’activation » : offert au SEUL compte en attente', () => {
  it('admin, compte en attente : l’acte est offert, en premier', () => {
    connecter('admin')
    expect(actions(mount(CompteActions, { props: { ligne: EN_ATTENTE } }))[0]).toBe('renvoyer-lien')
  })

  it.each([[false], [null], [undefined]])('activation_en_attente %s : l’acte n’est PAS offert (non mesuré ≠ en attente)', (statut) => {
    connecter('admin')
    expect(actions(mount(CompteActions, { props: { ligne: { ...EN_ATTENTE, activation_en_attente: statut } } }))).not.toContain('renvoyer-lien')
  })

  it('un acteur qui ne gère pas ce compte (enseignant, ou rang égal) n’a rien', () => {
    connecter('enseignant')
    expect(actions(mount(CompteActions, { props: { ligne: EN_ATTENTE } }))).toEqual([])
    connecter('coordinateur')
    expect(actions(mount(CompteActions, { props: { ligne: { ...EN_ATTENTE, role: 'coordinateur', role_brut: 'coordinateur' } } }))).toEqual([])
  })
})

describe('#788 — POST /users/{id}/activation-link', () => {
  it('vise l’id LOCAL, sans corps ; l’annonce NOMME l’adresse ; `fait` émis avec `lien_renvoye`', async () => {
    connecter('admin')
    repondre([200, RENVOYE()])
    const w = await renvoyer()
    expect(requetes).toEqual([{ method: 'post', url: '/users/101/activation-link', corps: undefined }])
    expect(w.find('[data-form="renvoyer-lien"] [role="status"]').text())
      .toBe('Un nouveau lien d\'activation est envoyé à bruno@ecole.test. L\'ancien lien ne vaut plus.')
    expect(w.find('[data-champ="lien-secours"]').exists()).toBe(false)
    expect(w.emitted('fait')).toEqual([[{ acte: 'lien_renvoye' }]])
  })

  it('rien ne part par courriel : le lien de SECOURS est montré, à transmettre à la main', async () => {
    connecter('admin')
    repondre([200, RENVOYE({ activation_envoyee_a: null, activation_url: SECOURS })])
    const w = await renvoyer()
    expect(w.find('[data-form="renvoyer-lien"] [role="status"]').text()).toContain('Aucun courriel ne part')
    expect(w.find('[data-champ="lien-secours"]').element.value).toBe(SECOURS)
  })

  it.each([
    [409, 'account_already_active', 'compteLienDejaActif'],
    [429, 'activation_link_recently_sent', 'compteLienTropTot'],
  ])('%i `%s` : le texte du CATALOGUE, jamais celui du serveur ; rien n’est émis', async (statut, motif, cle) => {
    expect(REASONS[motif]?.categorie).toBe(cle)
    connecter('admin')
    repondre([statut, { success: false, message: 'Texte serveur, jamais affiché', reason: motif }])
    const w = await renvoyer()
    const alerte = w.find('[data-form="renvoyer-lien"] [role="alert"]').text()
    expect(alerte).toBe(ERROR_MESSAGES[cle])
    expect(alerte).not.toContain('Texte serveur')
    expect(w.emitted('fait')).toBeUndefined()
  })

  it('sans réponse : acte INCERTAIN, dit, et la liste est relue (`incertain`)', async () => {
    connecter('admin')
    repondre([null, null])
    const w = await renvoyer()
    expect(w.find('[data-form="renvoyer-lien"] [role="alert"]').text()).toContain(ERROR_MESSAGES.compteActeIncertain)
    expect(w.emitted('incertain')).toHaveLength(1)
  })
})

describe('#788 — POST /activation/apercu : le jeton part dans le CORPS', () => {
  it('jamais dans l’URL (journaux, historique) ; la réponse `{ ecole, role }` est rendue telle quelle', async () => {
    repondre([200, { success: true, data: { ecole: 'École Fictive', role: 'enseignant' } }])
    const r = await apercuDActivation('jeton-secret')
    expect(requetes).toEqual([{ method: 'post', url: '/activation/apercu', corps: { token: 'jeton-secret' } }])
    expect(r.data).toEqual({ ecole: 'École Fictive', role: 'enseignant' })
  })
})

describe('#788 — le statut d’activation de chaque ligne', () => {
  const statuts = (users) => mount(UsersTable, {
    props: { users, sortField: 'name', sortAsc: true, totalPages: 1, currentPage: 1, filteredCount: users.length },
  }).findAll('[data-test="statut-activation"]').map((c) => c.text())

  it('en attente, actif, non mesuré : trois textes distincts ; jamais « Actif » par défaut', () => {
    expect(statuts([
      { _uid: 'a', name: 'A', role: 'enseignant', activation_en_attente: true },
      { _uid: 'b', name: 'B', role: 'enseignant', activation_en_attente: false },
      { _uid: 'c', name: 'C', role: 'enseignant', activation_en_attente: null },
      { _uid: 'd', name: 'D', role: 'enseignant' },
    ])).toEqual(['En attente d’activation', 'Actif', '—', '—'])
  })

  const roster = { etudiants: [{ id: 7, first_name: 'Awa', last_name: 'Élève', classe_id: 1 }], enseignants: [{ id: 8, first_name: 'Ali', last_name: 'Prof' }] }
  const parUid = (rows) => Object.fromEntries(rows.map((r) => [r._uid, r.activation_en_attente]))

  it('école autonome : les lignes du roster prennent le statut de leur compte LMS, par id LOCAL', () => {
    const rows = buildUserRows({
      ...roster, espace: ESPACES.LOCAL,
      administration: [{ id: 9, name: 'Coord', role: 'coordinateur', activation_en_attente: true }],
      comptesLocaux: [{ id: 7, activation_en_attente: false }, { id: '8', activation_en_attente: true }],
    })
    expect(parUid(rows)).toEqual({ 'etu-7': false, 'ens-8': true, 'lms-9': true })
  })

  it('école autonome, compte LMS absent ou sans statut lisible : la ligne reste non mesurée (`null`)', () => {
    const rows = buildUserRows({ ...roster, espace: ESPACES.LOCAL, comptesLocaux: [{ id: 7, activation_en_attente: 'oui' }] })
    expect(parUid(rows)).toEqual({ 'etu-7': null, 'ens-8': null })
  })

  it('école KLASSCI : un id KLASSCI n’est JAMAIS rapproché d’un compte LMS (deux espaces d’id)', () => {
    const rows = buildUserRows({ ...roster, espace: ESPACES.KLASSCI, comptesLocaux: [{ id: 7, activation_en_attente: true }] })
    expect(parUid(rows)).toEqual({ 'etu-7': null, 'ens-8': null })
  })
})

describe('#788 — le rapport d’import compte les liens d’activation envoyés', () => {
  const verdict = (counts) => mount(ImportJobReport, { props: { status: 'done', counts, rows: [] } }).text()

  it('`counts.liens` lu tel quel ; absent : « — », jamais un zéro inventé', () => {
    expect(verdict({ ok: 3, error: 0, liens: 2 })).toContain('2 lien(s) d\'activation envoyé(s).')
    expect(verdict({ ok: 3, error: 0 })).toContain('— lien(s) d\'activation envoyé(s).')
  })
})

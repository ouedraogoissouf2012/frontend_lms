/**
 * #781 — les données et le montage partagés par les tests de la page des demandes d'ouverture. Ce n'est pas un test :
 * Vitest ne collecte que les `*.test.*`.
 *
 * Les formes suivent le contrat du serveur (lms#1882, docs/openapi.yaml : `SchoolRequestListItem`,
 * `SchoolRequestValidated`, `ActivationEnvoi`). Le fichier de test garde son `vi.mock` du service : le montage
 * reçoit la page déjà importée sous ce mock.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'

export const LE = new Date(2026, 11, 14, 1, 42).toISOString()
/** `LE` tel que l'écran l'écrit (formatDateHeure, heure locale). */
export const DATE = '14 décembre 2026 à 1 h 42'
export const LIEN = 'http://127.0.0.1:4173/activation/JETON-UNIQUE'

/** Une ligne de `GET /admin/school-requests`, en attente sauf champs donnés. */
export const demande = (id, champs = {}) => ({
  id,
  nom_ecole: `École ${id}`,
  nom_demandeur: `Demandeur ${id}`,
  email_demandeur: `demandeur${id}@ecole.test`,
  telephone_demandeur: null,
  usage_prevu: 'Licence informatique',
  slug_souhaite: `ecole-${id}`,
  statut: 'en_attente',
  created_at: new Date(2026, 11, 12, 15, 34).toISOString(),
  decide_le: null,
  motif_refus: null,
  activation_envoi: { etat: null, le: null },
  ...champs,
})

/** Une page de la liste, telle que l'intercepteur d'api.js la rend. */
export const page = (data, meta = { current_page: 1, last_page: 1, total: data.length }) => ({ success: true, data, meta })

/** La réponse de `POST /validate` (SchoolRequestDecisionController::validate). */
export const validee = (adresse, etat, le = null) => ({
  success: true,
  message: 'Message du serveur, que l’écran ne recopie pas.',
  data: {
    institution: { id: 9, slug: 'institut-horizon', name: 'Institut Horizon' },
    activation_url: LIEN,
    activation_envoyee_a: adresse,
    activation_envoi: { etat, le },
  },
})

/** Une page de `GET ?statut=validee` où la demande 1 porte l'état d'envoi donné. */
export const pageValidees = (etat, le = null) =>
  page([demande(1, { statut: 'validee', decide_le: LE, activation_envoi: { etat, le } })])

/** Monte la page sous un routeur en mémoire ; la liste d'attente doit être simulée AVANT. */
export async function monterLaPage(Page) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/demandes', component: Page }] })
  await router.push('/demandes')
  const w = mount({ template: '<router-view />' }, {
    attachTo: document.body,
    global: { plugins: [router], stubs: { DashboardLayout: { template: '<div><slot /></div>' }, ContentLoader: { template: '<div />' } } },
  })
  await flushPromises()
  return w
}

export const carte = (w, id) => w.findAll('article.demande').find((a) => a.find('h2').text() === `École ${id}`)
export const bouton = (racine, texte) => racine.findAll('button').find((b) => b.text() === texte)

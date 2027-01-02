/**
 * #783 et #784 — les pièces communes des tests de l'écran « Sessions de formation » : les réponses du serveur (forme de
 * TrainingSessionController et PeriodeEnVue, origin/lms 92317517), le montage, et la lecture des deux formulaires.
 * #867-b : les deux formulaires s'ouvrent en fenêtre, par « Nouvelle formation » et « Nouvelle session » (`ouvrir`).
 */
import { mount, flushPromises } from '@vue/test-utils'

/** Une page paginée, comme `successResponse(..., meta)`. */
export const page = (data, current = 1, last = 1) => ({ success: true, data, meta: { current_page: current, last_page: last } })

/** Un programme comme `GET /programs` le rend : { id, titre, version }, rien d'autre. */
export const P = (id, titre, version = 1) => ({ id, titre, version })

/** Une période comme PeriodeEnVue la rend (dates en `YYYY-MM-DD` ou null). */
export const periode = (id, extra = {}) => ({
  id,
  libelle: `P${id}`,
  status: 'brouillon',
  phase: 'a_venir',
  en_cours: false,
  program_id: 3,
  program: { id: 3, titre: 'Alpha' },
  enrollment_opens_at: null,
  enrollment_closes_at: null,
  starts_on: null,
  ends_on: null,
  certificate_available_at: null,
  min_enrollments: null,
  tarif: null,
  devise: null,
  ...extra,
})

/** Un refus 422 tel qu'api.js le normalise. */
export const rejet422 = (fieldErrors) => Object.assign(new Error('HTTP 422'), { userMessage: 'agrégé', fieldErrors, response: { status: 422 } })

export async function monterLEcran(Ecran) {
  const w = mount(Ecran, {
    attachTo: document.body,
    global: { stubs: { DashboardLayout: { template: '<div><slot /></div>' }, ContentLoader: true } },
  })
  await flushPromises()
  return w
}

export const sectionFormation = (w) => w.find('form.creation-formation')
export const sectionPeriode = (w) => w.find('form.creation-periode')
export const bouton = (racine, texte) => racine.findAll('button').find((b) => b.text().trim() === texte)
export const fenetre = (w) => w.find('[role="dialog"]')

/** #867-b : ouvre une fenêtre de création par le bouton qui la nomme (« Nouvelle formation », « Nouvelle session »). */
export async function ouvrir(w, texte) {
  await bouton(w, texte).trigger('click')
  await flushPromises()
}

/** Soumet le formulaire de la section par son bouton (un clic, comme l'utilisateur). */
export async function cliquer(racine, texte) {
  await bouton(racine, texte).trigger('click')
  await flushPromises()
}

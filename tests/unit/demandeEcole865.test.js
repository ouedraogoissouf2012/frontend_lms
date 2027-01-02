/**
 * #865-a (recette du 22/12) — /ouvrir-une-ecole, « Demander un espace pour mon école » :
 * - E02 : le « Code d'école souhaité » est retiré du formulaire public. Décision du responsable produit (23/12) : le
 *   serveur fabrique le code à partir du nom de l'école, et le supradmin peut en imposer un autre à la validation. Le
 *   client n'envoie plus `slug_souhaite`, même s'il traîne dans les valeurs ; le serveur l'accepte toujours (un front
 *   déjà déployé continue de marcher) et l'admin le lit encore sur les anciennes demandes.
 * - E03 : l'exemple des « Formations prévues » est celui de la recette.
 * - Le titre de la page est celui de son entrée sur la page de connexion (#864).
 * - E04 minimal : avant l'envoi, « Comment ça se passe » dit déjà qui valide et par quel canal ; la page dit aussi,
 *   désormais, quoi faire si le lien tarde, comme l'écran « Demande envoyée ». Ni délai ni contact n'est annoncé :
 *   décision du user du 01/01/2027. E01 et T53 sont traités à part.
 * Les textes attendus sont écrits EN CLAIR : un test qui relirait les constantes du code ne prouverait rien.
 */
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const submitSchoolRequest = vi.fn()
vi.mock('@/services/schoolRegistration', () => ({
  submitSchoolRequest: (...a) => submitSchoolRequest(...a),
}))
// core.routes importe le service d'authentification (pour ses redirections, jamais à l'import).
vi.mock('@/services/api', () => ({
  auth: { getUser: () => null, isAuthenticated: () => false },
}))

import SchoolRequest from '@/views/SchoolRequest.vue'
import { useDemandeEcole } from '@/composables/useDemandeEcole'
import { coreRoutes } from '@/router/routes/core.routes'
import { CHAMPS, chargeUtile, erreursDuServeur, validerChamp } from '@/utils/demandeEcole'

const TITRE = 'Demander un espace pour mon école'
const CONSEIL = 'Rien reçu ? Regardez dans les courriers indésirables avant de refaire une demande.'
const EXEMPLE = 'Par exemple : BTS informatique, deux classes de première année…'
const VALIDE = Object.freeze({
  nom_demandeur: 'Awa Koné',
  email_demandeur: 'direction@monecole.ci',
  nom_ecole: "Institut Supérieur d'Abidjan",
  usage_prevu: 'BTS informatique, deux classes de première année',
  type_etablissement: 'superieur_prive',
})

const RouterLinkStub = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const monter = () => mount(SchoolRequest, { attachTo: document.body, global: { stubs: { 'router-link': RouterLinkStub, RouterLink: RouterLinkStub } } })

beforeEach(() => {
  submitSchoolRequest.mockReset()
  document.body.innerHTML = ''
})

describe("#865 — E02 : le code d'école souhaité est retiré du formulaire public", () => {
  it('les champs : ni code d’école, et le téléphone, seul facultatif (ordre des blocs : #865 E01)', () => {
    expect(CHAMPS.map((c) => c.cle)).toEqual([
      'nom_demandeur', 'email_demandeur', 'telephone_demandeur', 'nom_ecole', 'type_etablissement', 'type_etablissement_precision', 'usage_prevu',
    ])
    expect(CHAMPS.filter((c) => c.facultatif).map((c) => c.cle)).toEqual(['telephone_demandeur'])
  })

  it('la page : aucun champ ni libellé du code, le bouton « Ajouter un téléphone (facultatif) » ouvre le seul téléphone', async () => {
    const w = monter()
    expect(w.find('#slug_souhaite').exists()).toBe(false)
    expect(w.html()).not.toMatch(/slug_souhaite|code d['’]école/i)
    const bouton = w.findAll('button').find((b) => b.attributes('aria-expanded'))
    expect(bouton.text()).toBe('Ajouter un téléphone (facultatif)')
    await bouton.trigger('click')
    const zone = w.find(`#${bouton.attributes('aria-controls')}`)
    expect(zone.isVisible()).toBe(true)
    expect(zone.findAll('input, textarea, select').map((c) => c.attributes('id'))).toEqual(['telephone_demandeur'])
    expect(zone.findAll('label').map((l) => l.text())).toEqual(['Téléphone'])
    w.unmount()
  })

  it('sa règle est partie : la clé est inconnue du client, qui le dit au lieu de la juger valide', () => {
    expect(() => validerChamp('slug_souhaite', 'mon-ecole')).toThrow(/slug_souhaite/)
  })

  it('la charge utile ne le porte jamais, même s’il traîne dans les valeurs', () => {
    const charge = chargeUtile({ ...VALIDE, telephone_demandeur: '+225 07 00 00 00', slug_souhaite: 'mon-ecole' })
    expect(Object.keys(charge).sort()).toEqual(['email_demandeur', 'nom_demandeur', 'nom_ecole', 'telephone_demandeur', 'type_etablissement', 'usage_prevu'])
  })

  it('l’envoi : le serveur reçoit les champs saisis, sans slug_souhaite', async () => {
    submitSchoolRequest.mockResolvedValue({ data: { success: true } })
    const d = useDemandeEcole()
    for (const [cle, valeur] of Object.entries({ ...VALIDE, slug_souhaite: 'mon-ecole' })) d.modifier(cle, valeur)
    expect(await d.envoyer()).toBe('envoyee')
    expect(submitSchoolRequest).toHaveBeenCalledTimes(1)
    expect(submitSchoolRequest).toHaveBeenCalledWith({ ...VALIDE })
  })

  it('une 422 qui accuserait encore slug_souhaite n’est jamais tue : son message est dit à part', () => {
    expect(erreursDuServeur({ slug_souhaite: ['Ce code est déjà demandé.'] })).toEqual({ parChamp: {}, autres: ['Ce code est déjà demandé.'] })
  })
})

describe('#865 — E03 : l’exemple des formations prévues', () => {
  it('celui de la recette, sous « Formations prévues »', () => {
    expect(CHAMPS.find((c) => c.cle === 'usage_prevu').placeholder).toBe(EXEMPLE)
    const w = monter()
    expect(w.find('#usage_prevu').attributes('placeholder')).toBe(EXEMPLE)
    w.unmount()
  })
})

describe('#865 — le titre de la page, celui de son entrée sur la connexion', () => {
  it('les deux titres (grand écran, bandeau du téléphone) ; plus jamais « Ouvrir une école »', () => {
    const w = monter()
    expect(w.findAll('h1').map((h) => h.text())).toEqual([TITRE, TITRE])
    expect(w.text()).not.toContain('Ouvrir une école')
    w.unmount()
  })

  it('la route porte le même titre', () => {
    expect(coreRoutes.find((r) => r.path === '/ouvrir-une-ecole')?.meta?.title).toBe(TITRE)
  })
})

describe('#865 — E04 minimal : avant l’envoi, quoi faire si le lien tarde', () => {
  it('dans le panneau du grand écran, avec les étapes qui disent qui valide et par quel canal', () => {
    const w = monter()
    const panneau = w.find('aside').text()
    for (const t of ["KLASSCI l'examine et la valide", 'Vous activez votre compte par e-mail', CONSEIL]) expect(panneau).toContain(t)
    w.unmount()
  })

  it('au téléphone, sous « Comment ça se passe », après le formulaire', () => {
    const w = monter()
    const section = w.findAll('main section').find((s) => s.find('h2').exists() && s.find('h2').text() === 'Comment ça se passe')
    expect(section).toBeTruthy()
    expect(section.text()).toContain('Vous activez votre compte par e-mail')
    expect(section.text()).toContain(CONSEIL)
    w.unmount()
  })

  it('après l’envoi, le même conseil reste sur l’écran « Demande envoyée »', async () => {
    submitSchoolRequest.mockResolvedValue({ data: { success: true } })
    const w = monter()
    const { type_etablissement: type, ...textes } = VALIDE
    for (const [id, valeur] of Object.entries(textes)) await w.find(`#${id}`).setValue(valeur)
    // #865 E01 : le type d'établissement, exigé, se choisit par un bouton radio.
    await w.find(`input[type="radio"][name="type_etablissement"][value="${type}"]`).setValue(true)
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.find('[role="status"]').text()).toContain(CONSEIL)
    w.unmount()
  })
})

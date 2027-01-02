/**
 * #865 E01 (recette du 22/12, décision du user du 01/01/2027) — « Demander un espace pour mon école » :
 * - le type d'établissement, OBLIGATOIRE à l'écran, parmi cinq choix : « Université ou grande école », « Établissement
 *   d'enseignement supérieur privé (BTS, licence) », « Lycée ou collège », « Centre de formation professionnelle »,
 *   « Autre (préciser) » ; le champ de précision n'apparaît qu'avec « Autre » ;
 * - le formulaire en DEUX BLOCS : « Vos coordonnées » (nom, adresse e-mail, téléphone) et « Votre école » (nom, type,
 *   formations prévues) ;
 * - ce qui part au serveur suit ses règles (lms_backend#1981, en prod depuis le 01/01/2027, mode tolérant) : la
 *   précision est exigée avec `autre`, refusée avec tout autre type, 191 caractères au plus ; elle ne part donc jamais
 *   vide ni hors « Autre » ;
 * - l'écran supradmin des demandes dit le type, « Non renseigné » pour une demande déposée sans lui.
 * Les textes attendus sont écrits EN CLAIR : un test qui relirait les constantes du code ne prouverait rien.
 */
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const submitSchoolRequest = vi.fn()
vi.mock('@/services/schoolRegistration', () => ({
  submitSchoolRequest: (...a) => submitSchoolRequest(...a),
}))

import SchoolRequest from '@/views/SchoolRequest.vue'
import DemandeOuvertureCarte from '@/components/admin/demandes/DemandeOuvertureCarte.vue'
import { useDemandeEcole } from '@/composables/useDemandeEcole'
import { CHAMPS, chargeUtile, erreursDuServeur, validerChamp, validerLeFormulaire } from '@/utils/demandeEcole'

const TYPES = [
  ['universite_ou_grande_ecole', 'Université ou grande école'],
  ['superieur_prive', "Établissement d'enseignement supérieur privé (BTS, licence)"],
  ['lycee_ou_college', 'Lycée ou collège'],
  ['centre_de_formation_professionnelle', 'Centre de formation professionnelle'],
  ['autre', 'Autre (préciser)'],
]
const TYPE_REQUIS = 'Choisissez le type de votre établissement.'
const TYPE_HORS_LISTE = 'Choisissez le type de votre établissement dans la liste.'
const PRECISION_REQUISE = 'Précisez le type de votre établissement.'
const PRECISION_LIBELLE = "Précisez le type d'établissement"
const VALIDE = Object.freeze({
  nom_demandeur: 'Awa Koné',
  email_demandeur: 'direction@monecole.ci',
  nom_ecole: "Institut Supérieur d'Abidjan",
  usage_prevu: 'BTS informatique, deux classes de première année',
})
const x = (n) => 'a'.repeat(n)

const RouterLinkStub = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const monter = () => mount(SchoolRequest, { attachTo: document.body, global: { stubs: { 'router-link': RouterLinkStub, RouterLink: RouterLinkStub } } })
const radio = (w, valeur) => w.find(`input[type="radio"][name="type_etablissement"][value="${valeur}"]`)
const decrit = (w, el) => (el.attributes('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
  .map((ref) => w.find(`#${ref}`)).map((e) => (e.exists() ? e.text() : '(absent)')).join(' | ')

beforeEach(() => {
  submitSchoolRequest.mockReset()
  document.body.innerHTML = ''
})

describe('#865 E01 — le type d’établissement, côté règles', () => {
  it('un champ exigé de « Votre école », ses cinq choix dans l’ordre de la décision', () => {
    const type = CHAMPS.find((c) => c.cle === 'type_etablissement')
    expect(type).toEqual(expect.objectContaining({ libelle: "Type d'établissement", facultatif: false, bloc: 'ecole' }))
    expect(type.choix.map((c) => [c.valeur, c.libelle])).toEqual(TYPES)
    expect(Object.isFrozen(type.choix)).toBe(true)
  })

  it('les blocs : « Vos coordonnées » (nom, e-mail, téléphone) puis « Votre école » (nom, type, précision, formations)', () => {
    const par = (bloc) => CHAMPS.filter((c) => c.bloc === bloc).map((c) => c.cle)
    expect(par('coordonnees')).toEqual(['nom_demandeur', 'email_demandeur', 'telephone_demandeur'])
    expect(par('ecole')).toEqual(['nom_ecole', 'type_etablissement', 'type_etablissement_precision', 'usage_prevu'])
  })

  it('le type : exigé, et jamais hors de la liste', () => {
    expect(validerChamp('type_etablissement', '')).toBe(TYPE_REQUIS)
    expect(validerChamp('type_etablissement', undefined)).toBe(TYPE_REQUIS)
    expect(validerChamp('type_etablissement', 'ecole_primaire')).toBe(TYPE_HORS_LISTE)
    for (const [valeur] of TYPES) expect(validerChamp('type_etablissement', valeur)).toBeNull()
  })

  it('la précision : exigée avec « Autre », 191 caractères au plus ; ignorée avec tout autre type', () => {
    expect(validerChamp('type_etablissement_precision', '', { type_etablissement: 'autre' })).toBe(PRECISION_REQUISE)
    expect(validerChamp('type_etablissement_precision', '   ', { type_etablissement: 'autre' })).toBe(PRECISION_REQUISE)
    expect(validerChamp('type_etablissement_precision', x(191), { type_etablissement: 'autre' })).toBeNull()
    expect(validerChamp('type_etablissement_precision', x(192), { type_etablissement: 'autre' })).toBe('191 caractères au plus.')
    expect(validerChamp('type_etablissement_precision', '', { type_etablissement: 'lycee_ou_college' })).toBeNull()
    expect(validerChamp('type_etablissement_precision', x(300), {})).toBeNull()
  })

  it('le formulaire : le type manquant est accusé ; « Autre » sans précision aussi', () => {
    expect(validerLeFormulaire(VALIDE)).toEqual({ type_etablissement: TYPE_REQUIS })
    expect(validerLeFormulaire({ ...VALIDE, type_etablissement: 'autre' })).toEqual({ type_etablissement_precision: PRECISION_REQUISE })
    expect(validerLeFormulaire({ ...VALIDE, type_etablissement: 'autre', type_etablissement_precision: 'École de langues' })).toEqual({})
  })

  it('la charge : le type part ; la précision seulement avec « Autre », sans blancs, jamais vide', () => {
    expect(chargeUtile({ ...VALIDE, type_etablissement: 'lycee_ou_college' })).toEqual({ ...VALIDE, type_etablissement: 'lycee_ou_college' })
    expect(chargeUtile({ ...VALIDE, type_etablissement: 'autre', type_etablissement_precision: '  École de langues ' }))
      .toEqual({ ...VALIDE, type_etablissement: 'autre', type_etablissement_precision: 'École de langues' })
    expect(chargeUtile({ ...VALIDE, type_etablissement: 'autre', type_etablissement_precision: '  ' })).not.toHaveProperty('type_etablissement_precision')
    // Une précision saisie puis abandonnée pour un autre type ne part pas : le serveur la refuserait (422).
    expect(chargeUtile({ ...VALIDE, type_etablissement: 'superieur_prive', type_etablissement_precision: 'École de langues' }))
      .toEqual({ ...VALIDE, type_etablissement: 'superieur_prive' })
  })

  it('une 422 du serveur sur le type ou la précision est rattachée à son champ', () => {
    expect(erreursDuServeur({ type_etablissement: [TYPE_HORS_LISTE], type_etablissement_precision: [PRECISION_REQUISE] })).toEqual({
      parChamp: { type_etablissement: TYPE_HORS_LISTE, type_etablissement_precision: PRECISION_REQUISE },
      autres: [],
    })
  })
})

describe('#865 E01 — le type d’établissement, dans le composable', () => {
  it('un détour par « Autre » : la précision abandonnée ne part pas', async () => {
    submitSchoolRequest.mockResolvedValue({ data: { success: true } })
    const d = useDemandeEcole()
    for (const [cle, valeur] of Object.entries(VALIDE)) d.modifier(cle, valeur)
    d.modifier('type_etablissement', 'autre')
    d.modifier('type_etablissement_precision', 'École de langues')
    d.modifier('type_etablissement', 'centre_de_formation_professionnelle')
    expect(await d.envoyer()).toBe('envoyee')
    expect(submitSchoolRequest).toHaveBeenCalledWith({ ...VALIDE, type_etablissement: 'centre_de_formation_professionnelle' })
  })

  it('un envoi sans type est refusé sans appel, le type dans l’encadré entre l’e-mail et les formations', async () => {
    const d = useDemandeEcole()
    for (const [cle, valeur] of Object.entries({ ...VALIDE, email_demandeur: 'direction@monecole', usage_prevu: 'Licence' })) d.modifier(cle, valeur)
    expect(await d.envoyer()).toBe('refuse')
    expect(submitSchoolRequest).not.toHaveBeenCalled()
    expect(d.aCorriger.value.map((c) => c.cle)).toEqual(['email_demandeur', 'type_etablissement', 'usage_prevu'])
    expect(d.erreurs.value.type_etablissement).toBe(TYPE_REQUIS)
  })

  it('une 422 sur la précision s’efface quand le type change : jamais d’erreur sur un champ caché', async () => {
    submitSchoolRequest.mockRejectedValue({ response: { status: 422 }, fieldErrors: { type_etablissement_precision: ['Refusée.'] } })
    const d = useDemandeEcole()
    for (const [cle, valeur] of Object.entries({ ...VALIDE, type_etablissement: 'autre', type_etablissement_precision: 'X' })) d.modifier(cle, valeur)
    expect(await d.envoyer()).toBe('refuse')
    expect(d.aCorriger.value.map((c) => c.cle)).toEqual(['type_etablissement_precision'])
    d.modifier('type_etablissement', 'lycee_ou_college')
    expect(d.erreurs.value).toEqual({})
    expect(d.aCorriger.value).toEqual([])
  })
})

describe('#865 E01 — la page : deux blocs et le type d’établissement', () => {
  it('« Vos coordonnées » puis « Votre école », titrés, chacun avec ses champs dans l’ordre', () => {
    const w = monter()
    const blocs = w.findAll('form section').map((s) => ({
      titre: s.find('h2').exists() ? s.find('h2').text() : null,
      champs: [...new Set(s.findAll('[name]').map((e) => e.attributes('name')))],
      nomme: s.attributes('aria-labelledby') === s.find('h2').attributes('id'),
    }))
    expect(blocs).toEqual([
      { titre: 'Vos coordonnées', champs: ['nom_demandeur', 'email_demandeur', 'telephone_demandeur'], nomme: true },
      { titre: 'Votre école', champs: ['nom_ecole', 'type_etablissement', 'usage_prevu'], nomme: true },
    ])
    // L'introduction compte les informations exigées : cinq désormais.
    expect(w.text()).toContain("Cinq informations suffisent. Aucun compte n'est créé avant la validation.")
    w.unmount()
  })

  it('un groupe de boutons radio sous sa légende, exigé, les cinq libellés, aucun coché, pas de précision', () => {
    const w = monter()
    const groupe = w.find('fieldset#type_etablissement')
    expect(groupe.exists()).toBe(true)
    expect(groupe.attributes('role')).toBe('radiogroup')
    expect(groupe.attributes('aria-required')).toBe('true')
    expect(groupe.find('legend').text()).toBe("Type d'établissement")
    const radios = groupe.findAll('input[type="radio"]')
    expect(radios.map((r) => [r.element.value, r.element.labels[0].textContent.trim()])).toEqual(TYPES)
    expect(radios.every((r) => r.attributes('name') === 'type_etablissement' && !r.element.checked)).toBe(true)
    expect(w.find('#type_etablissement_precision').exists()).toBe(false)
    w.unmount()
  })

  it('« Autre (préciser) » fait paraître la précision, libellée ; un autre type la retire', async () => {
    const w = monter()
    await radio(w, 'autre').setValue(true)
    const precision = w.find('#type_etablissement_precision')
    expect(precision.exists()).toBe(true)
    expect(precision.element.labels[0].textContent.trim()).toBe(PRECISION_LIBELLE)
    expect(precision.element.closest('section').querySelector('h2').textContent).toBe('Votre école')
    await radio(w, 'lycee_ou_college').setValue(true)
    expect(w.find('#type_etablissement_precision').exists()).toBe(false)
    w.unmount()
  })

  it('un envoi sans type : le groupe accusé (aria-invalid, aria-describedby), le lien de l’encadré mène au 1er choix', async () => {
    const w = monter()
    await w.find('form').trigger('submit')
    await flushPromises()
    const groupe = w.find('fieldset#type_etablissement')
    expect(groupe.attributes('aria-invalid')).toBe('true')
    expect(decrit(w, groupe)).toBe(TYPE_REQUIS)
    const lien = w.find('[role="alert"] a[href="#type_etablissement"]')
    expect(lien.text()).toBe("Type d'établissement")
    await lien.trigger('click')
    expect(document.activeElement).toBe(radio(w, 'universite_ou_grande_ecole').element)
    await radio(w, 'superieur_prive').setValue(true)
    expect(groupe.attributes('aria-invalid')).toBeUndefined()
    w.unmount()
  })

  it('« Autre » sans précision : la précision accusée, et l’envoi complet part avec les deux clés', async () => {
    submitSchoolRequest.mockResolvedValue({ data: { success: true } })
    const w = monter()
    for (const [cle, valeur] of Object.entries(VALIDE)) await w.find(`#${cle}`).setValue(valeur)
    await radio(w, 'autre').setValue(true)
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(submitSchoolRequest).not.toHaveBeenCalled()
    expect(w.find('#type_etablissement_precision').attributes('aria-invalid')).toBe('true')
    expect(decrit(w, w.find('#type_etablissement_precision'))).toBe(PRECISION_REQUISE)
    await w.find('#type_etablissement_precision').setValue('École de langues')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(submitSchoolRequest).toHaveBeenCalledWith({ ...VALIDE, type_etablissement: 'autre', type_etablissement_precision: 'École de langues' })
    w.unmount()
  })
})

describe('#865 E01 — l’écran supradmin des demandes dit le type', () => {
  const DEMANDE = Object.freeze({
    id: 7, nom_ecole: 'Institut Horizon', nom_demandeur: 'Aïcha Koné', email_demandeur: 'aicha@horizon.ci',
    telephone_demandeur: null, usage_prevu: 'BTS comptabilité', statut: 'en_attente', created_at: '2027-01-01T10:00:00Z',
    type_etablissement: null, type_etablissement_precision: null,
  })
  const typeLu = (demande) => {
    const w = mount(DemandeOuvertureCarte, { props: { demande } })
    const ligne = w.findAll('dt').find((dt) => dt.text() === "Type d'établissement")
    const texte = ligne ? ligne.element.nextElementSibling?.textContent.trim() : '(intitulé absent)'
    w.unmount()
    return texte
  }

  it.each(TYPES.filter(([v]) => v !== 'autre'))('%s : « %s »', (valeur, libelle) => {
    expect(typeLu({ ...DEMANDE, type_etablissement: valeur })).toBe(libelle)
  })

  it('« Autre » : sa précision, telle que saisie', () => {
    expect(typeLu({ ...DEMANDE, type_etablissement: 'autre', type_etablissement_precision: 'École de langues' })).toBe('Autre : École de langues')
  })

  it('une demande sans type (déposée avant E01) : « Non renseigné », comme le téléphone', () => {
    expect(typeLu(DEMANDE)).toBe('Non renseigné')
    const sansCle = { ...DEMANDE }
    delete sansCle.type_etablissement
    expect(typeLu(sansCle)).toBe('Non renseigné')
  })

  it('un type que l’écran ne connaît pas n’est jamais montré brut', () => {
    expect(typeLu({ ...DEMANDE, type_etablissement: 'ecole_primaire' })).toBe('Type non reconnu')
  })
})

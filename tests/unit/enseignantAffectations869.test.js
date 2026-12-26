/**
 * #869 (recette du 22/12, ENS05 et ENS06) — « Gérer les affectations » d'un enseignant, en fenêtre
 * (EnseignantAffectations + useEnseignantAffectations).
 *
 * Une matière, puis ses classes ; une ligne par matière ; les associations dites AVANT la validation ; le bouton qui
 * nomme l'action (« Affecter les 2 matières »). La validation n'envoie que la différence : un ajout par
 * `POST /classes/{c}/matieres`, un retrait par `PATCH /classes/{c}/matieres/{m}` { enseignant_id: null } (la matière
 * reste au programme, ses séances et présences aussi, T36). Revalider n'envoie rien (aucun doublon, T34).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

const s = vi.hoisted(() => ({ matieres: vi.fn(), classes: vi.fn(), rattacher: vi.fn(), designer: vi.fn() }))
vi.mock('@/services/klassci', () => ({ klassciService: { getAdminMatieres: (...a) => s.matieres(...a) } }))
vi.mock('@/services/classesDeLEtablissement', () => ({ listerClassesDeLEtablissement: (...a) => s.classes(...a) }))
vi.mock('@/services/localCatalogue', () => ({
  localCatalogueService: { rattacherMatiere: (...a) => s.rattacher(...a), designerEnseignant: (...a) => s.designer(...a) },
}))

import EnseignantAffectations from '@/components/admin/EnseignantAffectations.vue'

const MATIERES = [{ id: 1, nom: 'Développement web' }, { id: 2, nom: 'Bases de données' }, { id: 3, nom: 'Algorithmique' }]
const CLASSES = [{ id: 10, libelle: 'BTS 1A' }, { id: 11, libelle: 'BTS 1B' }]
const NOUVELLE = { id: 7, nom: 'Aminata Kouamé', email: 'aminata@e.test', matieres: [] }
const AMINATA = {
  ...NOUVELLE,
  matieres: [
    { id: 1, nom: 'Développement web', classes: [{ id: 10, nom: 'BTS 1A' }, { id: 11, nom: 'BTS 1B' }] },
    { id: 2, nom: 'Bases de données', classes: [{ id: 11, nom: 'BTS 1B' }] },
  ],
}
const PAUL = { id: 8, nom: 'Paul', prenom: 'N.', matieres: [{ id: 3, nom: 'Algorithmique', classes: [{ id: 10, nom: 'BTS 1A' }] }] }

const monter = async (enseignant, enseignants = [enseignant]) => {
  const w = mount(EnseignantAffectations, { props: { enseignant, enseignants }, attachTo: document.body })
  await flushPromises()
  return w
}
const fenetre = () => document.querySelector('[role="dialog"]')
const ligne = (matiereId) => document.querySelector(`fieldset[data-matiere="${matiereId}"]`)
const coche = (matiereId, classeId) => ligne(matiereId).querySelector(`input[data-classe="${classeId}"]`)
const valider = () => document.querySelector('[data-test="valider-affectations"]')
const lignesDApercu = () => [...document.querySelectorAll('[data-test="apercu"] li')].map((li) => li.textContent.trim())
const apercu = () => lignesDApercu().join(' | ')
async function cliquer(el) {
  el.click()
  await flushPromises()
}
async function ajouterMatiere(w, id) {
  await w.find('[data-champ="matiere-a-ajouter"]').setValue(String(id))
  await cliquer(document.querySelector('[data-test="ajouter-matiere"]'))
}
async function soumettre() {
  document.querySelector('form.affectations').dispatchEvent(new Event('submit', { cancelable: true }))
  await flushPromises()
}

beforeEach(() => {
  s.matieres.mockReset().mockResolvedValue({ success: true, data: { matieres: MATIERES } })
  s.classes.mockReset().mockResolvedValue(CLASSES)
  s.rattacher.mockReset().mockResolvedValue({ success: true })
  s.designer.mockReset().mockResolvedValue({ success: true })
})
afterEach(() => {
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('#869 — la fenêtre « Gérer les affectations »', () => {
  it('nommée pour l’enseignant ; ses affectations pré-cochées, une ligne par matière', async () => {
    const w = await monter(AMINATA)
    expect(fenetre().getAttribute('aria-labelledby')).toBeTruthy()
    expect(document.getElementById(fenetre().getAttribute('aria-labelledby')).textContent).toBe('Gérer les affectations de Aminata Kouamé')
    expect(ligne(1).querySelector('legend').textContent).toBe('Développement web')
    expect([coche(1, 10).checked, coche(1, 11).checked, coche(2, 10).checked, coche(2, 11).checked]).toEqual([true, true, false, true])
    expect(valider().getAttribute('aria-disabled')).toBe('true')
    w.unmount()
  })

  it('une liste en panne est DITE, sans rien inventer', async () => {
    s.matieres.mockRejectedValue({ userMessage: 'Les matières sont indisponibles.' })
    const w = await monter(NOUVELLE)
    expect(document.querySelector('[role="alert"]').textContent).toContain('Les matières sont indisponibles.')
    w.unmount()
  })

  it('liste des matières en panne : chaque ligne garde le nom lu sur l’enseignant', async () => {
    s.matieres.mockRejectedValue({ userMessage: 'Indisponible.' })
    s.classes.mockRejectedValue({ userMessage: 'Indisponible.' })
    const w = await monter(AMINATA)
    expect(ligne(1).querySelector('legend').textContent).toBe('Développement web')
    // Une liste en panne n'est pas une école sans classe.
    expect(ligne(1).textContent).not.toContain('aucune classe')
    w.unmount()
  })

  it('« Annuler » émet `fermer` sans rien envoyer', async () => {
    const w = await monter(AMINATA)
    coche(1, 11).click()
    await flushPromises()
    await cliquer(document.querySelector('[data-test="fermer-affectations"]'))
    expect(w.emitted('fermer')).toHaveLength(1)
    expect(s.designer).not.toHaveBeenCalled()
    w.unmount()
  })
})

describe('#869 — ENS05/ENS06 : une matière, puis ses classes ; plusieurs matières à la fois', () => {
  it('les trois associations de la recette, dites avant validation, puis envoyées exactement', async () => {
    const w = await monter(NOUVELLE)
    await ajouterMatiere(w, 1)
    coche(1, 10).click()
    coche(1, 11).click()
    await flushPromises()
    await ajouterMatiere(w, 2)
    coche(2, 11).click()
    await flushPromises()
    expect(apercu()).toContain('Ajoutée : Développement web en BTS 1A')
    expect(apercu()).toContain('Ajoutée : Développement web en BTS 1B')
    expect(apercu()).toContain('Ajoutée : Bases de données en BTS 1B')
    expect(apercu()).not.toContain('Bases de données en BTS 1A')
    expect(valider().textContent.trim()).toBe('Affecter les 2 matières')
    await soumettre()
    expect(s.rattacher.mock.calls).toEqual([
      [10, { matiereId: 1, enseignantId: 7 }], [11, { matiereId: 1, enseignantId: 7 }], [11, { matiereId: 2, enseignantId: 7 }],
    ])
    expect(document.querySelector('[role="status"]').textContent).toBe('Affectations enregistrées : 3 associations ajoutées.')
    expect(w.emitted('enregistre')).toHaveLength(1)
    w.unmount()
  })

  it('T34 : revalider n’envoie rien (aucun doublon)', async () => {
    const w = await monter(NOUVELLE)
    await ajouterMatiere(w, 1)
    coche(1, 10).click()
    await flushPromises()
    await soumettre()
    expect(valider().getAttribute('aria-disabled')).toBe('true')
    await soumettre()
    expect(s.rattacher).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('une matière déjà dans la liste n’est plus offerte à l’ajout', async () => {
    const w = await monter(AMINATA)
    const offertes = [...document.querySelectorAll('[data-champ="matiere-a-ajouter"] option:not([disabled])')].map((o) => o.textContent)
    expect(offertes).toEqual(['Algorithmique'])
    w.unmount()
  })

  it('un couple déjà assuré par un autre : l’aperçu nomme le titulaire remplacé', async () => {
    const w = await monter(NOUVELLE, [NOUVELLE, PAUL])
    await ajouterMatiere(w, 3)
    coche(3, 10).click()
    await flushPromises()
    expect(apercu()).toContain('Ajoutée : Algorithmique en BTS 1A (remplace Paul N.)')
    w.unmount()
  })

  it('pendant l’envoi, un second clic n’envoie rien', async () => {
    let finir
    s.rattacher.mockImplementation(() => new Promise((r) => { finir = r }))
    const w = await monter(NOUVELLE)
    await ajouterMatiere(w, 1)
    coche(1, 10).click()
    await flushPromises()
    soumettre()
    await soumettre()
    expect(s.rattacher).toHaveBeenCalledTimes(1)
    finir({ success: true })
    await flushPromises()
    w.unmount()
  })
})

describe('#869 — T36 : retirer une association laisse les autres intactes', () => {
  it('décocher Développement web en BTS 1B : UN PATCH enseignant nul, rien d’autre', async () => {
    const w = await monter(AMINATA)
    coche(1, 11).click()
    await flushPromises()
    expect(lignesDApercu()).toEqual(['Retirée : Développement web en BTS 1B'])
    expect(valider().textContent.trim()).toBe('Enregistrer les affectations')
    await soumettre()
    expect(s.designer.mock.calls).toEqual([[11, 1, null]])
    expect(s.rattacher).not.toHaveBeenCalled()
    expect(document.querySelector('[role="status"]').textContent).toBe('Affectations enregistrées : 1 association retirée.')
    w.unmount()
  })

  it('« Retirer cette matière » retire tous ses couples', async () => {
    const w = await monter(AMINATA)
    await cliquer(ligne(2).querySelector('button'))
    expect(ligne(2)).toBe(null)
    await soumettre()
    expect(s.designer.mock.calls).toEqual([[11, 2, null]])
    w.unmount()
  })
})

describe('#869 — un refus en cours de route', () => {
  async function deuxAjouts(w) {
    await ajouterMatiere(w, 1)
    coche(1, 10).click()
    coche(1, 11).click()
    await flushPromises()
  }

  it('s’arrête au refus, le nomme ; ce qui est fait est acquis, le reste demeure à valider', async () => {
    s.rattacher.mockResolvedValueOnce({ success: true }).mockRejectedValueOnce({ response: { status: 404 } })
    const w = await monter(NOUVELLE)
    await deuxAjouts(w)
    await soumettre()
    expect(document.querySelector('[role="alert"]').textContent)
      .toBe(`Non enregistrée : Développement web en BTS 1B. ${ERROR_MESSAGES.programmeIntrouvable}`)
    expect(w.emitted('enregistre')).toHaveLength(1)
    expect(lignesDApercu()).toEqual(['Ajoutée : Développement web en BTS 1B'])
    s.rattacher.mockResolvedValue({ success: true })
    await soumettre()
    expect(s.rattacher.mock.calls.at(-1)).toEqual([11, { matiereId: 1, enseignantId: 7 }])
    w.unmount()
  })

  it('sans réponse : peut-être enregistré, la liste est relue, revalider est sans risque', async () => {
    s.rattacher.mockRejectedValue({ userMessage: 'Le serveur ne répond pas.' })
    const w = await monter(NOUVELLE)
    await deuxAjouts(w)
    await soumettre()
    expect(document.querySelector('[role="alert"]').textContent).toContain(ERROR_MESSAGES.affectationIncertaine)
    expect(w.emitted('enregistre')).toHaveLength(1)
    w.unmount()
  })

  it('un 422 : le message du serveur', async () => {
    s.rattacher.mockRejectedValue({ response: { status: 422 }, fieldErrors: { enseignant_id: ['Formateur introuvable.'] } })
    const w = await monter(NOUVELLE)
    await deuxAjouts(w)
    await soumettre()
    expect(document.querySelector('[role="alert"]').textContent).toBe('Non enregistrée : Développement web en BTS 1A. Formateur introuvable.')
    expect(w.emitted('enregistre')).toBeUndefined()
    w.unmount()
  })
})

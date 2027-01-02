/**
 * #867-b (recette du 22/12 : UX01, CL05 appliqué à Sessions ; décision du user du 23/12 : fenêtre modale) — créer une
 * session, ou une formation, SANS quitter la liste des sessions.
 * - En-tête : « Nouvelle session », puis « Nouvelle formation » (#866 : choisir une formation existante d'abord),
 *   au-dessus de la liste ; aucun formulaire ouvert au chargement.
 * - La fenêtre : un dialogue nommé « Nouvelle session », « Annuler » ; Échap ferme et rend le focus au bouton ; un refus
 *   garde la saisie ; un double envoi ne part qu'une fois ; le succès ferme, relit la liste, dit « Session « … » créée »
 *   avec « Voir la session ».
 * - Trois états distincts : aucune session (« Créer ma première session »), archivées masquées (#611), erreur de
 *   chargement (« Réessayer » sur une panne passagère seulement, jamais sur un refus).
 * - Vocabulaire (décision du 01/01, #866 S01) : aucun « période » dans ce que 867-b ajoute à l'écran.
 * Le service est simulé ; la vue, les composants et les composables sont les vrais.
 */
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/composables/useConfirm', () => ({ useConfirm: () => ({ confirm: vi.fn(async () => true) }) }))
const list = vi.fn()
const listPrograms = vi.fn()
const createProgram = vi.fn()
const createPeriod = vi.fn()
vi.mock('@/services/trainingSessions', () => ({
  trainingSessionsService: {
    list: (...a) => list(...a),
    listPrograms: (...a) => listPrograms(...a),
    createProgram: (...a) => createProgram(...a),
    createPeriod: (...a) => createPeriod(...a),
  },
}))

import AdminTrainingSessions from '@/views/admin/AdminTrainingSessions.vue'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { P, bouton, fenetre, monterLEcran, ouvrir, page, periode, rejet422 } from '../helpers/sessions783'

const montes = []
async function monter() {
  const w = await monterLEcran(AdminTrainingSessions)
  montes.push(w)
  return w
}
afterEach(() => {
  while (montes.length) montes.pop().unmount()
  document.body.innerHTML = ''
})

/** La liste (page 1, sans archivées) et la lecture AVEC les archivées (l'état vide), chacune la sienne. */
function servir({ liste = [periode(4)], avecArchivees = [] } = {}) {
  list.mockImplementation(async (_page, options) => page(options?.archivees ? avecArchivees : liste))
}

const touche = (key) => (document.activeElement ?? document).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
const avant = (a, b) => Boolean(a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING)
const panne = (status) => Object.assign(new Error(`HTTP ${status}`), { userMessage: 'Lecture impossible (serveur).', response: { status } })

/** Ouvre « Nouvelle session » comme l'utilisateur : le bouton a le focus, puis le clic. */
async function ouvrirSession(w, texte = 'Nouvelle session') {
  bouton(w, texte).element.focus()
  await ouvrir(w, texte)
}

async function remplirEtEnvoyer(w, libelle = 'Programmation – BTS 1 – Groupe A') {
  await w.find('select#program_id').setValue('3')
  await w.find('#libelle').setValue(libelle)
  await w.find('form.creation-periode').trigger('submit')
  await flushPromises()
}

beforeEach(() => {
  for (const f of [list, listPrograms, createProgram, createPeriod]) f.mockReset()
  servir()
  listPrograms.mockResolvedValue(page([P(3, 'Alpha')]))
})

describe('#867-b — l’en-tête : les créations à la demande, au-dessus de la liste', () => {
  it('« Nouvelle session », puis « Nouvelle formation », avant la liste ; aucun formulaire ouvert', async () => {
    const w = await monter()
    const [session, formation] = [bouton(w, 'Nouvelle session'), bouton(w, 'Nouvelle formation')]
    expect(avant(session, formation)).toBe(true)
    expect(avant(formation, w.find('article.period-card'))).toBe(true)
    expect(w.findAll('form')).toHaveLength(0)
    expect(fenetre(w).exists()).toBe(false)
  })
})

describe('#867-b — la fenêtre « Nouvelle session »', () => {
  it('un dialogue nommé « Nouvelle session », avec « Annuler » ; la liste reste derrière ; le focus entre', async () => {
    const w = await monter()
    await ouvrirSession(w)
    const dialogue = fenetre(w)
    expect(dialogue.find(`#${dialogue.attributes('aria-labelledby')}`).text()).toBe('Nouvelle session')
    expect(bouton(dialogue, 'Annuler')).toBeDefined()
    expect(bouton(dialogue, 'Créer la période').attributes('type')).toBe('submit')
    expect(w.find('article.period-card').exists()).toBe(true)
    expect(dialogue.element.contains(document.activeElement)).toBe(true)
  })

  it('« Annuler » ferme sans rien envoyer, et le focus revient à « Nouvelle session »', async () => {
    const w = await monter()
    await ouvrirSession(w)
    await ouvrir(w, 'Annuler')
    expect(fenetre(w).exists()).toBe(false)
    expect(createPeriod).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(bouton(w, 'Nouvelle session').element)
  })

  it('Échap ferme, et le focus revient à « Nouvelle session »', async () => {
    const w = await monter()
    await ouvrirSession(w)
    touche('Escape')
    await flushPromises()
    expect(fenetre(w).exists()).toBe(false)
    expect(document.activeElement).toBe(bouton(w, 'Nouvelle session').element)
  })

  it('un refus du serveur garde la fenêtre ouverte, la saisie, et le dit sous le libellé', async () => {
    createPeriod.mockRejectedValue(rejet422({ libelle: ['Ce libellé est déjà pris (serveur).'] }))
    const w = await monter()
    await ouvrirSession(w)
    await remplirEtEnvoyer(w, 'Groupe A')
    expect(fenetre(w).exists()).toBe(true)
    expect(w.find('#libelle').element.value).toBe('Groupe A')
    expect(w.find('#libelle-erreur').text()).toBe('Ce libellé est déjà pris (serveur).')
    expect(w.find('.creation-annoncee').text()).toBe('')
  })

  it('un envoi en vol : un 2ᵉ envoi ne part pas, et Échap ne ferme pas la fenêtre', async () => {
    let repondre
    createPeriod.mockImplementation(() => new Promise((r) => { repondre = r }))
    const w = await monter()
    await ouvrirSession(w)
    await remplirEtEnvoyer(w)
    await w.find('form.creation-periode').trigger('submit')
    touche('Escape')
    await flushPromises()
    expect(createPeriod).toHaveBeenCalledTimes(1)
    expect(fenetre(w).exists()).toBe(true)
    repondre({ success: true, data: periode(9, { libelle: 'Groupe A' }) })
    await flushPromises()
    expect(fenetre(w).exists()).toBe(false)
  })

  it('le succès ferme la fenêtre, relit la liste, et dit la session créée avec « Voir la session »', async () => {
    createPeriod.mockResolvedValue({ success: true, data: periode(9, { libelle: 'Programmation – BTS 1 – Groupe A' }) })
    const w = await monter()
    const lecturesAvant = list.mock.calls.length
    await ouvrirSession(w)
    await remplirEtEnvoyer(w)

    expect(fenetre(w).exists()).toBe(false)
    expect(list.mock.calls.length).toBeGreaterThan(lecturesAvant)
    expect(w.findAll('article.period-card').map((c) => c.attributes('data-periode-id'))).toEqual(['9', '4'])
    const annonce = w.find('.creation-annoncee[role="status"]')
    expect(annonce.find('span').text())
      .toBe('Session « Programmation – BTS 1 – Groupe A » créée, en brouillon. Étape suivante : publiez-la depuis sa carte, dans la liste.')
    await bouton(annonce, 'Voir la session').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(w.find('article[data-periode-id="9"]').element)
  })
})

describe('#867-b — la fenêtre « Nouvelle formation »', () => {
  it('un dialogue nommé « Nouvelle formation » ; le succès le ferme et propose la session suivante', async () => {
    createProgram.mockResolvedValue({ success: true, data: P(12, 'OHADA') })
    const w = await monter()
    bouton(w, 'Nouvelle formation').element.focus()
    await ouvrir(w, 'Nouvelle formation')
    const dialogue = fenetre(w)
    expect(dialogue.find(`#${dialogue.attributes('aria-labelledby')}`).text()).toBe('Nouvelle formation')
    listPrograms.mockResolvedValue(page([P(3, 'Alpha'), P(12, 'OHADA')]))
    await w.find('#titre').setValue('OHADA')
    await w.find('form.creation-formation').trigger('submit')
    await flushPromises()

    expect(fenetre(w).exists()).toBe(false)
    expect(w.find('.creation-annoncee span').text()).toBe('Formation « OHADA » créée. Étape suivante : créez une session pour cette formation.')
    await ouvrirSession(w, 'Créer une session pour cette formation')
    expect(w.find('select#program_id').element.value).toBe('12')
  })
})

describe('#867-b (CL05) — trois états distincts', () => {
  it('aucune session, même archivée : « Aucune session pour le moment » et « Créer ma première session »', async () => {
    servir({ liste: [], avecArchivees: [] })
    const w = await monter()
    const vide = w.find('.empty-state')
    expect(vide.attributes('data-etat')).toBe('sans-session')
    expect(vide.text()).toContain('Aucune session pour le moment')
    expect(vide.text()).not.toContain(ERROR_MESSAGES.periodesArchiveesMasquees)
    expect(list).toHaveBeenCalledWith(1, { archivees: true })
  })

  it('« Créer ma première session » ouvre la fenêtre ; après le succès, le focus va à « Nouvelle session »', async () => {
    servir({ liste: [], avecArchivees: [] })
    createPeriod.mockResolvedValue({ success: true, data: periode(9, { libelle: 'Groupe A' }) })
    const w = await monter()
    await ouvrirSession(w, 'Créer ma première session')
    expect(fenetre(w).exists()).toBe(true)
    servir({ liste: [periode(9, { libelle: 'Groupe A' })] })
    await remplirEtEnvoyer(w, 'Groupe A')
    expect(w.find('.empty-state').exists()).toBe(false)
    expect(document.activeElement).toBe(bouton(w, 'Nouvelle session').element)
  })

  it('des sessions archivées seulement : le message de #611, sans « Aucune session »', async () => {
    servir({ liste: [], avecArchivees: [periode(7, { status: 'archivee' })] })
    const w = await monter()
    const vide = w.find('.empty-state')
    expect(vide.attributes('data-etat')).toBe('archivees-masquees')
    expect(vide.text()).toBe(ERROR_MESSAGES.periodesArchiveesMasquees)
    expect(bouton(w, 'Créer ma première session')).toBeUndefined()
  })

  it('la lecture des archivées échoue : le message prudent de #611, jamais « Aucune session »', async () => {
    list.mockImplementation(async (_page, options) => {
      if (options?.archivees) throw panne(503)
      return page([])
    })
    const w = await monter()
    expect(w.find('.empty-state').attributes('data-etat')).toBe('archivees-masquees')
  })

  it('une panne passagère (503) : l’erreur est dite, sans état vide ; « Réessayer » relit la liste', async () => {
    list.mockRejectedValueOnce(panne(503))
    const w = await monter()
    const alerte = w.find('.erreur-de-chargement[role="alert"]')
    expect(alerte.text()).toContain('Lecture impossible (serveur).')
    expect(w.find('.empty-state').exists()).toBe(false)
    await bouton(alerte, 'Réessayer').trigger('click')
    await flushPromises()
    expect(w.find('.erreur-de-chargement').exists()).toBe(false)
    expect(w.find('article.period-card').exists()).toBe(true)
  })

  it('un refus (403) : l’erreur est dite, sans « Réessayer » ni état vide', async () => {
    list.mockRejectedValueOnce(panne(403))
    const w = await monter()
    expect(w.find('.erreur-de-chargement').text()).toContain('Lecture impossible (serveur).')
    expect(bouton(w.find('.erreur-de-chargement'), 'Réessayer')).toBeUndefined()
    expect(w.find('.empty-state').exists()).toBe(false)
  })
})

describe('#867-b — vocabulaire (décision du 01/01, #866 S01) : ce que 867-b ajoute dit « session »', () => {
  it('en-tête, fenêtre, annonce et état vide : aucun « période »', async () => {
    servir({ liste: [], avecArchivees: [] })
    createPeriod.mockResolvedValue({ success: true, data: periode(9, { libelle: 'Groupe A' }) })
    const w = await monter()
    const textes = [w.find('.header-actions').text(), w.find('.empty-state').text()]
    await ouvrirSession(w)
    textes.push(fenetre(w).find('.modal-title').text())
    await remplirEtEnvoyer(w, 'Groupe A')
    textes.push(w.find('.creation-annoncee').text())
    expect(textes.every((t) => t.length > 0)).toBe(true)
    expect(textes.filter((t) => /périodes?\b/i.test(t))).toEqual([])
  })
})

/**
 * #784 (remarque n° 6 du test du 12/12) — « Il y a des champs non expliqués (exemple : le tarif). Quand je clique sur
 * « Créer la période », je ne vois rien qui change. »
 *
 * Mesuré : trois 422 en production (une clôture des inscriptions après le début), écrits dans le bandeau du HAUT de la
 * page ; le tarif en « unité la plus petite », la devise saisie à la main, l'attestation sans explication, la règle des
 * dates écrite nulle part ; « session » et « période » mêlés.
 *
 * Ce que ces tests tiennent (ARRÊT 1 validé, D3 à D6) :
 * - chaque champ est expliqué ; la devise se choisit (XOF par défaut) ; un seul mot, « période » ;
 * - R1 : la règle des dates est affichée ; des dates désordonnées sont dites sous le champ fautif, en direct, et
 *   « Créer la période » reste inactif, sa raison dite ; RIEN ne part ;
 * - R2 : un 422 sous son champ, le reste dans l'alerte de la section ;
 * - R3 : la réussite se dit dans la section, avec l'étape suivante ; la période rendue par le serveur est EN TÊTE de la
 *   liste, marquée « Nouvelle » (le tri du serveur peut la mettre hors de la page 1), et « Voir la période » y mène.
 *
 * #867-b (modification DÉCLARÉE, décision du user du 23/12) : le formulaire s'ouvre dans la fenêtre « Nouvelle
 * session » (titre de la fenêtre, #866 S01) ; le titre de section « 2. Une période… » disparaît. Un succès FERME la
 * fenêtre : la réussite se dit sur la page (CreationAnnoncee), avec l'étape suivante et « Voir la session ». Rouverte,
 * la fenêtre repart vide, la formation gardée. Les textes du formulaire restent ceux de #784 (lot A de #866).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'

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
import { AIDE_TARIF, DEVISES } from '@/utils/tarifDeLaPeriode'
import { REGLE_DES_DATES } from '@/utils/ordreDesDates'
import { P, bouton, cliquer, fenetre, monterLEcran, ouvrir, page, periode, rejet422, sectionPeriode } from '../helpers/sessions783'

const SUCCES = 'Session « Année 2026-2027 » créée, en brouillon. Étape suivante : publiez-la depuis sa carte, dans la liste.'

/** #867-b : l'écran monté, la fenêtre « Nouvelle session » ouverte. */
async function monterEtOuvrir() {
  const w = await monterLEcran(AdminTrainingSessions)
  await ouvrir(w, 'Nouvelle session')
  return w
}
const AIDE_ATTESTATION = 'Date prévue pour remettre l\'attestation. Elle est enregistrée ; rien ne s\'ouvre automatiquement à cette date.'

beforeEach(() => {
  document.body.innerHTML = ''
  for (const f of [list, listPrograms, createProgram, createPeriod]) f.mockReset()
  list.mockResolvedValue(page([periode(4)]))
  listPrograms.mockResolvedValue(page([P(3, 'Alpha')]))
})

async function remplir(w, champs) {
  for (const [id, valeur] of Object.entries(champs)) await w.find(`#${id}`).setValue(valeur)
}

const BASE = { program_id: '3', libelle: 'Année 2026-2027' }
const aide = (w, id) => w.find(`#${id}-aide`).text()

describe('#784 — chaque champ dit ce qu’il attend', () => {
  it('la fenêtre s’appelle « Nouvelle session » ; les textes du formulaire restent ceux de #784', async () => {
    const w = await monterEtOuvrir()
    expect(fenetre(w).find('.modal-title').text()).toBe('Nouvelle session')
    expect(sectionPeriode(w).find('h2').exists()).toBe(false)
    expect(sectionPeriode(w).text()).not.toMatch(/session/i)
    w.unmount()
  })

  it('le libellé, le tarif et l’attestation ont leur aide ; la règle des dates est affichée', async () => {
    const w = await monterEtOuvrir()
    expect(aide(w, 'libelle')).toBe('Le nom de la période, par exemple « Année 2026-2027 ».')
    expect(w.find('label[for="tarif"]').text()).toBe('Tarif (FCFA)')
    expect(aide(w, 'tarif')).toBe(AIDE_TARIF)
    expect(w.find('label[for="certificate_available_at"]').text()).toBe("Mise à disposition de l'attestation")
    expect(aide(w, 'certificate_available_at')).toBe(AIDE_ATTESTATION)
    expect(sectionPeriode(w).find('#periode-regle-dates').text()).toBe(REGLE_DES_DATES)
    w.unmount()
  })

  it('la devise se choisit dans une liste, XOF par défaut ; plus de saisie libre', async () => {
    const w = await monterEtOuvrir()
    const devise = w.find('select#devise')
    expect(devise.exists()).toBe(true)
    expect(devise.findAll('option').map((o) => o.text())).toEqual(DEVISES.map((d) => d.libelle))
    expect(devise.element.value).toBe('XOF')
    expect(w.find('input#devise').exists()).toBe(false)
    w.unmount()
  })
})

describe('#784 — R1 : des dates désordonnées ne partent pas, et c’est dit sous le champ fautif', () => {
  it('la saisie du 12/12 : le défaut sous « Début », en direct, la borne posée, le bouton inactif, rien ne part', async () => {
    const w = await monterEtOuvrir()
    await remplir(w, { ...BASE, enrollment_closes_at: '2027-01-31', starts_on: '2026-12-12' })

    const debut = w.find('#starts_on')
    expect(w.find('#starts_on-erreur').text()).toBe('Le début des cours ne peut pas précéder la clôture des inscriptions.')
    expect(debut.attributes('aria-invalid')).toBe('true')
    expect(debut.attributes('min')).toBe('2027-01-31')
    const creer = bouton(sectionPeriode(w), 'Créer la période')
    expect(creer.attributes('aria-disabled')).toBe('true')
    expect(creer.attributes('aria-describedby')).toBe('periode-raison')
    expect(w.find('#periode-raison').text()).toBe('Pour créer la période : corrigez l\'ordre des dates.')

    await cliquer(sectionPeriode(w), 'Créer la période')
    expect(createPeriod).not.toHaveBeenCalled()
    w.unmount()
  })

  it('remises dans l’ordre, le défaut s’efface et le bouton revient', async () => {
    const w = await monterEtOuvrir()
    await remplir(w, { ...BASE, enrollment_closes_at: '2027-01-31', starts_on: '2026-12-12' })
    await remplir(w, { starts_on: '2027-02-01' })

    expect(w.find('#starts_on-erreur').text()).toBe('')
    expect(bouton(sectionPeriode(w), 'Créer la période').attributes('aria-disabled')).toBe('false')
    expect(w.find('#periode-raison').text()).toBe('')
    w.unmount()
  })

  it('sans formation ni libellé : la raison les nomme', async () => {
    const w = await monterEtOuvrir()
    expect(w.find('#periode-raison').text()).toBe('Pour créer la période : choisissez une formation, donnez un libellé.')
    w.unmount()
  })

  it('un tarif à virgule ou négatif : dit sous le champ, et la raison le compte', async () => {
    const w = await monterEtOuvrir()
    await remplir(w, { ...BASE, tarif: '12.5' })
    expect(w.find('#tarif-erreur').text()).toBe('Le tarif s\'écrit en nombre entier de FCFA, sans virgule ni signe.')
    expect(w.find('#periode-raison').text()).toBe('Pour créer la période : corrigez le tarif.')
    await remplir(w, { tarif: '-5' })
    expect(w.find('#tarif-erreur').text()).toBe('Le tarif s\'écrit en nombre entier de FCFA, sans virgule ni signe.')
    w.unmount()
  })
})

describe('#784 — ce qui part au serveur', () => {
  it('la formation en nombre, le tarif en entier, et la devise (XOF par défaut) AVEC le tarif', async () => {
    createPeriod.mockResolvedValue({ success: true, data: periode(9, { libelle: 'Année 2026-2027' }) })
    const w = await monterEtOuvrir()
    await remplir(w, { ...BASE, tarif: '150000' })
    await cliquer(sectionPeriode(w), 'Créer la période')

    expect(createPeriod).toHaveBeenCalledWith(expect.objectContaining({ program_id: 3, libelle: 'Année 2026-2027', tarif: 150000, devise: 'XOF' }))
    w.unmount()
  })

  it('sans tarif, aucune devise ne part : une devise sans montant ne dit rien', async () => {
    createPeriod.mockResolvedValue({ success: true, data: periode(9, { libelle: 'Année 2026-2027' }) })
    const w = await monterEtOuvrir()
    await remplir(w, BASE)
    await cliquer(sectionPeriode(w), 'Créer la période')

    const envoye = createPeriod.mock.calls[0][0]
    expect(envoye).not.toHaveProperty('tarif')
    expect(envoye).not.toHaveProperty('devise')
    w.unmount()
  })
})

describe('#784 — R2 : l’échec se dit dans la section', () => {
  it('un 422 sous son champ, le reste dans l’alerte de la section ; aucun bandeau en haut', async () => {
    createPeriod.mockRejectedValue(rejet422({ starts_on: ['Date refusée (serveur).'], min_enrollments: ['Autre refus.'] }))
    const w = await monterEtOuvrir()
    await remplir(w, { ...BASE, starts_on: '2027-02-01' })
    await cliquer(sectionPeriode(w), 'Créer la période')

    expect(w.find('#starts_on-erreur').text()).toBe('Date refusée (serveur).')
    expect(w.find('#starts_on').attributes('aria-invalid')).toBe('true')
    expect(sectionPeriode(w).find('.creation__alerte[role="alert"]').text()).toBe('Autre refus.')
    expect(w.find('.banner[role="alert"]').exists()).toBe(false)
    expect(w.find('#libelle').element.value).toBe('Année 2026-2027')
    w.unmount()
  })
})

describe('#784 — R3 : la réussite se voit, et la période aussi', () => {
  async function creerAnnee(w) {
    await remplir(w, BASE)
    await cliquer(sectionPeriode(w), 'Créer la période')
  }

  it('le succès ferme la fenêtre et se dit sur la page, avec l’étape suivante', async () => {
    createPeriod.mockResolvedValue({ success: true, data: periode(9, { libelle: 'Année 2026-2027' }), message: 'Texte serveur' })
    const w = await monterEtOuvrir()
    await creerAnnee(w)

    expect(fenetre(w).exists()).toBe(false)
    expect(w.find('.creation-annoncee[role="status"] span').text()).toBe(SUCCES)
    expect(w.text()).not.toContain('Texte serveur')
    expect(w.find('.status-region').text()).toBe('')
    w.unmount()
  })

  it('hors de la page 1 du serveur, la période créée est EN TÊTE de la liste, marquée « Nouvelle »', async () => {
    createPeriod.mockResolvedValue({ success: true, data: periode(9, { libelle: 'Année 2026-2027' }) })
    const w = await monterEtOuvrir()
    await creerAnnee(w)

    const cartes = w.findAll('article.period-card')
    expect(cartes).toHaveLength(2)
    expect(cartes[0].attributes('data-periode-id')).toBe('9')
    expect(cartes[0].find('.period-nouvelle').text()).toBe('Nouvelle')
    expect(cartes[1].find('.period-nouvelle').exists()).toBe(false)
    w.unmount()
  })

  it('déjà sur la page 1 : une seule carte, jamais un doublon', async () => {
    createPeriod.mockResolvedValue({ success: true, data: periode(9, { libelle: 'Année 2026-2027' }) })
    const w = await monterEtOuvrir()
    list.mockResolvedValue(page([periode(4), periode(9, { libelle: 'Année 2026-2027' })]))
    await creerAnnee(w)

    expect(w.findAll('article.period-card').map((c) => c.attributes('data-periode-id'))).toEqual(['9', '4'])
    w.unmount()
  })

  it('« Voir la session » porte le focus sur la carte nouvelle', async () => {
    createPeriod.mockResolvedValue({ success: true, data: periode(9, { libelle: 'Année 2026-2027' }) })
    const w = await monterEtOuvrir()
    await creerAnnee(w)
    await bouton(w.find('.creation-annoncee'), 'Voir la session').trigger('click')
    await flushPromises()

    expect(document.activeElement).toBe(w.find('article[data-periode-id="9"]').element)
    w.unmount()
  })

  it('rouverte, la fenêtre garde la formation ; les autres champs sont vides ; la devise revient à XOF', async () => {
    createPeriod.mockResolvedValue({ success: true, data: periode(9, { libelle: 'Année 2026-2027' }) })
    const w = await monterEtOuvrir()
    await remplir(w, { ...BASE, starts_on: '2027-02-01', tarif: '5000' })
    await w.find('select#devise').setValue('XAF')
    await cliquer(sectionPeriode(w), 'Créer la période')
    await ouvrir(w, 'Nouvelle session')

    expect(w.find('select#program_id').element.value).toBe('3')
    expect(w.find('#libelle').element.value).toBe('')
    expect(w.find('#starts_on').element.value).toBe('')
    expect(w.find('#tarif').element.value).toBe('')
    expect(w.find('select#devise').element.value).toBe('XOF')
    w.unmount()
  })
})

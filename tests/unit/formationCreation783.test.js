/**
 * #783 (remarque n° 5 du test du 12/12) — « Quand j'ai cliqué sur « Créer le programme », les champs se sont vidés.
 * Rien ne montre que cela a été fait. »
 *
 * Mesuré sur origin/dev 9833d7ed : le succès s'écrivait dans un bandeau en HAUT de la page (AdminTrainingSessions.vue
 * :18), hors de vue de la section remplie ; aucune liste des formations ; l'erreur, en haut aussi (:15).
 *
 * Ce que ces tests tiennent (ARRÊT 1 validé, D2 et D3), selon R1 à R3 de src/components/ui/README.md :
 * - R3 : le succès se dit DANS la section, en nommant la formation, avec l'étape suivante ;
 * - la formation créée apparaît dans « Formations de l'école », marquée « Nouvelle » (contrat actuel : titre et
 *   version ; description, nombre de périodes et modification attendent lms_backend#1904) ;
 * - la section 2 est présélectionnée sur elle ;
 * - R1 : sans titre, « Créer la formation » est inactif, sa raison est dite, rien ne part ;
 * - R2 : un 422 sur le titre sous le champ, tout autre échec dans l'alerte de la section ; jamais en haut de la page.
 *
 * Le service est simulé ; la vue, les composants et les composables sont les vrais.
 *
 * #867-b (modification DÉCLARÉE, décision du user du 23/12) : le formulaire s'ouvre dans la fenêtre « Nouvelle
 * formation » ; un succès la FERME, et c'est la page qui le dit (CreationAnnoncee), avec l'étape suivante et « Créer une
 * session pour cette formation ». « Formations de l'école » est une carte de la page. R1 et R2 restent dans la fenêtre.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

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
import { P, bouton, cliquer, fenetre, monterLEcran, ouvrir, page, rejet422, sectionFormation } from '../helpers/sessions783'

const SUCCES = 'Formation « OHADA » créée. Étape suivante : créez une session pour cette formation.'

beforeEach(() => {
  document.body.innerHTML = ''
  for (const f of [list, listPrograms, createProgram, createPeriod]) f.mockReset()
  list.mockResolvedValue(page([]))
  listPrograms.mockResolvedValue(page([P(3, 'Alpha')]))
})

/** Le serveur crée « OHADA » (id 12) et la relit dans la liste des programmes. */
function creationReussie() {
  createProgram.mockResolvedValue({ success: true, data: P(12, 'OHADA'), message: 'Texte serveur, jamais affiché' })
  listPrograms.mockResolvedValue(page([P(3, 'Alpha'), P(12, 'OHADA')]))
}

async function creer(w, titre = 'OHADA') {
  await ouvrir(w, 'Nouvelle formation')
  await w.find('#titre').setValue(titre)
  await cliquer(sectionFormation(w), 'Créer la formation')
}

describe('#783 — une formation créée se voit (R3) ; #867-b : la fenêtre se ferme, la page le dit', () => {
  it('le succès ferme la fenêtre et se dit sur la page, nommé, avec l’étape suivante', async () => {
    creationReussie()
    const w = await monterLEcran(AdminTrainingSessions)
    await creer(w)

    expect(fenetre(w).exists()).toBe(false)
    const annonce = w.find('.creation-annoncee[role="status"]')
    expect(annonce.find('span').text()).toBe(SUCCES)
    expect(bouton(annonce, 'Créer une session pour cette formation')).toBeDefined()
    expect(w.text()).not.toContain('Texte serveur')
    expect(w.find('.status-region').text()).toBe('')
    w.unmount()
  })

  it('la région du succès est là dès le montage, vide', async () => {
    const w = await monterLEcran(AdminTrainingSessions)
    expect(w.find('.creation-annoncee[role="status"]').text()).toBe('')
    w.unmount()
  })

  it('la formation créée apparaît dans « Formations de l’école », marquée « Nouvelle » ; les autres non', async () => {
    creationReussie()
    const w = await monterLEcran(AdminTrainingSessions)
    await creer(w)

    const liste = w.find('.formations')
    expect(liste.find('h3').text()).toBe("Formations de l'école")
    const lignes = liste.findAll('li.formation')
    expect(lignes.map((l) => l.find('.formation__titre').text())).toEqual(['Alpha', 'OHADA'])
    expect(lignes[1].find('.formation__nouvelle').text()).toBe('Nouvelle')
    expect(lignes[0].find('.formation__nouvelle').exists()).toBe(false)
    w.unmount()
  })

  it('aucune formation : la liste le dit ; une version au-delà de 1 est dite', async () => {
    listPrograms.mockResolvedValue(page([]))
    let w = await monterLEcran(AdminTrainingSessions)
    expect(w.find('.formations').text()).toContain("Aucune formation pour l'instant.")
    w.unmount()

    listPrograms.mockResolvedValue(page([P(12, 'OHADA', 2)]))
    w = await monterLEcran(AdminTrainingSessions)
    expect(w.find('li.formation .formation__titre').text()).toBe('OHADA (version 2)')
    w.unmount()
  })

  it('« Créer une session pour cette formation » ouvre « Nouvelle session », présélectionnée sur elle', async () => {
    creationReussie()
    const w = await monterLEcran(AdminTrainingSessions)
    await creer(w)
    await ouvrir(w, 'Créer une session pour cette formation')
    expect(fenetre(w).attributes('aria-labelledby')).toBeDefined()
    expect(fenetre(w).find('.modal-title').text()).toBe('Nouvelle session')
    expect(w.find('select#program_id').element.value).toBe('12')
    w.unmount()
  })
})

describe('#783 — R1 : une formation sans titre ne part pas, et la raison est dite', () => {
  it.each(['', '   '])('titre « %s » : bouton inactif, relié à sa raison, et un clic n’envoie rien', async (titre) => {
    const w = await monterLEcran(AdminTrainingSessions)
    await ouvrir(w, 'Nouvelle formation')
    await w.find('#titre').setValue(titre)
    const creerBtn = bouton(sectionFormation(w), 'Créer la formation')

    expect(creerBtn.attributes('aria-disabled')).toBe('true')
    expect(creerBtn.attributes('aria-describedby')).toBe('formation-raison')
    expect(w.find('#formation-raison').text()).toBe('Donnez un titre pour créer la formation.')
    await cliquer(sectionFormation(w), 'Créer la formation')
    expect(createProgram).not.toHaveBeenCalled()
    w.unmount()
  })

  it('avec un titre : actif, et la raison se tait', async () => {
    const w = await monterLEcran(AdminTrainingSessions)
    await ouvrir(w, 'Nouvelle formation')
    await w.find('#titre').setValue('OHADA')
    expect(bouton(sectionFormation(w), 'Créer la formation').attributes('aria-disabled')).toBe('false')
    expect(w.find('#formation-raison').text()).toBe('')
    w.unmount()
  })
})

describe('#783 — R2 : l’échec se dit dans la section, jamais en haut de la page', () => {
  it('un 422 sur le titre : sous le champ, relié, le focus y revient ; l’alerte de la section reste vide', async () => {
    createProgram.mockRejectedValue(rejet422({ titre: ['Ce titre est refusé (serveur).'] }))
    const w = await monterLEcran(AdminTrainingSessions)
    await creer(w)

    const titre = w.find('#titre')
    expect(w.find('#titre-erreur').text()).toBe('Ce titre est refusé (serveur).')
    expect(titre.attributes('aria-invalid')).toBe('true')
    expect(titre.attributes('aria-describedby').split(' ')).toContain('titre-erreur')
    expect(document.activeElement).toBe(titre.element)
    expect(sectionFormation(w).find('.creation__alerte[role="alert"]').text()).toBe('')
    expect(titre.element.value).toBe('OHADA')
    expect(fenetre(w).exists()).toBe(true)
    w.unmount()
  })

  it('un autre échec : dans l’alerte de la section ; aucun bandeau d’erreur en haut', async () => {
    createProgram.mockRejectedValue(Object.assign(new Error('HTTP 503'), { userMessage: ERROR_MESSAGES.server }))
    const w = await monterLEcran(AdminTrainingSessions)
    await creer(w)

    expect(sectionFormation(w).find('.creation__alerte[role="alert"]').text()).toBe(ERROR_MESSAGES.server)
    expect(w.find('.banner[role="alert"]').exists()).toBe(false)
    expect(fenetre(w).exists()).toBe(true)
    expect(w.find('.creation-annoncee').text()).toBe('')
    w.unmount()
  })
})

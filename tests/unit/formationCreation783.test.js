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
import { P, bouton, cliquer, monterLEcran, page, rejet422, sectionFormation } from '../helpers/sessions783'

const SUCCES = 'Formation « OHADA » créée. Étape suivante : créez une période pour cette formation, ci-dessous.'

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
  await w.find('#titre').setValue(titre)
  await cliquer(sectionFormation(w), 'Créer la formation')
}

describe('#783 — une formation créée se voit, là où on l’a créée (R3)', () => {
  it('le succès se dit dans la section, nommé, avec l’étape suivante ; le haut de la page reste muet', async () => {
    creationReussie()
    const w = await monterLEcran(AdminTrainingSessions)
    await creer(w)

    const annonce = sectionFormation(w).find('.creation__annonce[role="status"]')
    expect(annonce.text()).toBe(SUCCES)
    expect(w.text()).not.toContain('Texte serveur')
    expect(w.find('.status-region').text()).toBe('')
    expect(w.find('#titre').element.value).toBe('')
    w.unmount()
  })

  it('la région du succès est là dès le montage, vide', async () => {
    const w = await monterLEcran(AdminTrainingSessions)
    expect(sectionFormation(w).find('.creation__annonce[role="status"]').text()).toBe('')
    w.unmount()
  })

  it('la formation créée apparaît dans « Formations de l’école », marquée « Nouvelle » ; les autres non', async () => {
    creationReussie()
    const w = await monterLEcran(AdminTrainingSessions)
    await creer(w)

    const liste = sectionFormation(w).find('.formations')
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
    expect(sectionFormation(w).find('.formations').text()).toContain("Aucune formation pour l'instant.")
    w.unmount()

    listPrograms.mockResolvedValue(page([P(12, 'OHADA', 2)]))
    w = await monterLEcran(AdminTrainingSessions)
    expect(sectionFormation(w).find('li.formation .formation__titre').text()).toBe('OHADA (version 2)')
    w.unmount()
  })

  it('la section 2 est présélectionnée sur la formation qui vient d’être créée', async () => {
    creationReussie()
    const w = await monterLEcran(AdminTrainingSessions)
    await creer(w)
    expect(w.find('select#program_id').element.value).toBe('12')
    w.unmount()
  })
})

describe('#783 — R1 : une formation sans titre ne part pas, et la raison est dite', () => {
  it.each(['', '   '])('titre « %s » : bouton inactif, relié à sa raison, et un clic n’envoie rien', async (titre) => {
    const w = await monterLEcran(AdminTrainingSessions)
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
    w.unmount()
  })

  it('un autre échec : dans l’alerte de la section ; aucun bandeau d’erreur en haut', async () => {
    createProgram.mockRejectedValue(Object.assign(new Error('HTTP 503'), { userMessage: ERROR_MESSAGES.server }))
    const w = await monterLEcran(AdminTrainingSessions)
    await creer(w)

    expect(sectionFormation(w).find('.creation__alerte[role="alert"]').text()).toBe(ERROR_MESSAGES.server)
    expect(w.find('.banner[role="alert"]').exists()).toBe(false)
    expect(sectionFormation(w).find('.creation__annonce').text()).toBe('')
    w.unmount()
  })
})

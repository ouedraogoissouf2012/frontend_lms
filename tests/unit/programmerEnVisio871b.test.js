/**
 * #871-b, VIS02 / VIS04 (recette du 22/12) — la confirmation « Programmer en visio » dit ce qu'elle programme.
 *
 * Avant : « Voulez-vous programmer une visioconférence Jitsi pour cette séance ? », sans rien de la séance. Elle
 * montre désormais le titre, la classe, le créneau, l'enseignant responsable, et qui pourra démarrer : le
 * responsable, ou un coordinateur (`visio.animer` n'est qu'à l'enseignement : PermissionsDuRole ; un coordinateur
 * gère toute séance de son école, un enseignant la sienne : VisioActorAuthorization::canManage). Ni l'admin ni la
 * gestion ne la démarrent.
 *
 * Hors de cette PR, déclaré : l'ÉTAT DE L'INVITATION du responsable n'est exposé par aucune ressource
 * (lms_backend#1941, point 2) ; rien n'en est dit tant que le serveur ne le rend pas.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, reactive } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const h = vi.hoisted(() => ({ toggleVisio: vi.fn() }))
vi.mock('@/services/lms', () => ({ default: { toggleVisio: h.toggleVisio, endVisio: vi.fn() } }))
vi.mock('@/services/klassci', () => ({
  klassciService: new Proxy({}, { get: () => vi.fn().mockResolvedValue({ success: true, data: [] }) }),
}))

import { confirmDialog } from '@/services/confirmDialog'
import { useAdminSeances } from '@/composables/useAdminSeances'
import { useVisioActions } from '@/composables/useVisioActions'
import { isoAvecDecalage } from '@/utils/dateLocale'

// La carte du TP de demain (SeanceCalendarProjection) : `enseignant` est son responsable (SeanceIdentite, lms#1908).
const TP = {
  id: 90, titre: 'TP de demain',
  date_debut: isoAvecDecalage('2026-12-26T10:00'), date_fin: isoAvecDecalage('2026-12-26T12:00'), heure_fin_estimee: true,
  matiere: { id: 5, nom: 'Mathématiques' }, classe: { id: 11, nom: '6e A' }, enseignant: { id: 40, nom: 'Awa Koné' },
}

const dialogue = () => document.body.querySelector('.modal-container, [role="dialog"]') ?? document.body
const cliquer = (texte) => [...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === texte)?.click()

beforeEach(() => {
  setActivePinia(createPinia())
  h.toggleVisio.mockReset()
  h.toggleVisio.mockResolvedValue({ success: true, data: {} })
})
afterEach(() => { document.body.innerHTML = '' })

describe('confirmDialog — des détails, en liste de définitions', () => {
  it('chaque libellé (dt) suivi de sa valeur (dd), sous le message', async () => {
    const reponse = confirmDialog({ title: 'Programmer en visio', message: 'Message', details: [{ libelle: 'Classe', valeur: '6e A' }] })
    await flushPromises()
    const dl = document.body.querySelector('dl')
    expect(dl.querySelector('dt').textContent).toBe('Classe')
    expect(dl.querySelector('dd').textContent).toBe('6e A')
    cliquer('Annuler')
    await expect(reponse).resolves.toBe(false)
  })

  it('sans détails : aucune liste (les autres confirmations ne changent pas)', async () => {
    const reponse = confirmDialog({ message: 'Message seul' })
    await flushPromises()
    expect(document.body.querySelector('dl')).toBeNull()
    cliquer('Annuler')
    await reponse
  })
})

describe('les deux sites qui programment une visio montrent la séance', () => {
  async function confirmerApres(action) {
    const fin = action()
    await flushPromises()
    const texte = dialogue().textContent
    cliquer('Programmer en visio')
    await fin
    return texte
  }

  it('Séances de la gestion (« Activer Visio »)', async () => {
    let api
    mount(defineComponent({ setup() { api = useAdminSeances(); return () => null } }))
    await flushPromises()
    const texte = await confirmerApres(() => api.enableVisio(TP))
    expect(texte).toContain('TP de demain')
    expect(texte).toContain('6e A')
    expect(texte).toContain('Awa Koné, ou un coordinateur de l’école')
    expect(texte).not.toContain('Jitsi')
    expect(h.toggleVisio).toHaveBeenCalledWith(90, true, 'jitsi')
  })

  it('fiche de classe et fiche de séance (VisioManager)', async () => {
    let api
    mount(defineComponent({ setup() { api = useVisioActions(reactive({ seance: TP }), vi.fn()); return () => null } }))
    const texte = await confirmerApres(() => api.programmerVisio())
    expect(texte).toContain('TP de demain')
    expect(texte).toContain('Awa Koné')
    expect(h.toggleVisio).toHaveBeenCalledWith(90, true, 'jitsi')
  })

  it('annulée : rien ne part', async () => {
    let api
    mount(defineComponent({ setup() { api = useVisioActions(reactive({ seance: TP }), vi.fn()); return () => null } }))
    const fin = api.programmerVisio()
    await flushPromises()
    cliquer('Annuler')
    await fin
    expect(h.toggleVisio).not.toHaveBeenCalled()
  })
})

/**
 * #794 (remarque n° 11) — l'identifiant technique de la salle (« Salle : lms_b7511a34… ») ne veut rien dire pour
 * l'utilisateur : il n'est plus jamais affiché. Un statut clair le remplace : « Visio prête », « En cours »,
 * « Terminée ». Trois endroits l'affichaient : la carte de l'enseignant, le panneau du coordinateur, le détail.
 */
import { mount } from '@vue/test-utils'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { role: 'enseignant' } }) }))

import SeanceCardActions from '@/components/seances/SeanceCardActions.vue'
import CoordinatorVisioPanel from '@/components/seances/CoordinatorVisioPanel.vue'
import SeanceDetailsVisio from '@/components/seances/SeanceDetailsVisio.vue'
import { statutDeLaVisio } from '@/utils/statutDeLaVisio'

const SALLE = 'lms_b7511a34051e8bf9203cd015dab8e4b8eec369ae'

describe('#794 — le statut de la visio, en clair', () => {
  it.each([
    ['programmee', 'Visio prête'],
    ['active', 'En cours'],
    ['terminee', 'Terminée'],
  ])('%s → « %s »', (statut, libelle) => {
    expect(statutDeLaVisio(statut)).toBe(libelle)
  })

  it('un statut inconnu ne s’invente pas', () => {
    expect(statutDeLaVisio('inconnu')).toBeNull()
    expect(statutDeLaVisio(null)).toBeNull()
  })
})

describe('#794 — l’identifiant technique de la salle n’est jamais affiché', () => {
  it('carte de l’enseignant, visio programmée : « Visio prête », sans identifiant', () => {
    const seance = { id: 1, visio: { enabled: true, status: 'programmee', room_id: SALLE } }
    for (const isEnseignant of [true, false]) {
      const w = mount(SeanceCardActions, { props: { seance, isEnseignant } })
      expect(w.text()).not.toContain(SALLE)
      expect(w.text()).not.toContain('Salle')
      expect(w.text()).toContain('Visio prête')
    }
  })

  it('panneau du coordinateur : le statut, sans identifiant', () => {
    for (const [visio_status, libelle] of [['programmee', 'Visio prête'], ['active', 'En cours']]) {
      const w = mount(CoordinatorVisioPanel, { props: { seance: { id: 1, visio_enabled: true, visio_status, visio_room_id: SALLE } } })
      expect(w.text()).not.toContain(SALLE)
      expect(w.text()).not.toContain('Salle')
      expect(w.text()).toContain(libelle)
    }
  })

  it('détail de la séance : plus de « Room ID »', () => {
    const w = mount(SeanceDetailsVisio, {
      props: { visio: { enabled: true, status: 'programmee', room_id: SALLE }, seance: { id: 1 }, isTeacher: true },
    })
    expect(w.text()).not.toContain(SALLE)
    expect(w.text()).not.toContain('Room ID')
  })
})

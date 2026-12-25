/**
 * #882 — la fiche relue après la fin de la visio montrait « Fenêtre visio fermée » ET « Rejoindre le cours » : la
 * visio terminée avant la fin de sa fenêtre (fin anticipée) restait « accessible » pour l'apprenant. Lu dans l'E2E du
 * correctif (run 51733957595). Une visio terminée n'offre plus d'entrée ; une visio en direct, toujours.
 */
import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import SeanceDetailsVisio from '@/components/seances/SeanceDetailsVisio.vue'

const seance = { id: 42 }
const apprenant = (visio) => mount(SeanceDetailsVisio, { props: { visio, seance, isStudent: true, roomActive: true } })
const boutonRejoindre = (w) => w.findAll('button').find((b) => b.text().includes('Rejoindre le cours'))

describe('#882 — une visio terminée n’offre plus d’entrée à l’apprenant', () => {
  it('terminée dans sa fenêtre (fin anticipée) : ni « Rejoindre le cours », ni « COURS EN DIRECT »', () => {
    const w = apprenant({ enabled: true, status: 'terminee', window: { is_accessible: true, has_started: true, has_ended: false } })

    expect(boutonRejoindre(w)).toBeUndefined()
    expect(w.text()).not.toContain('COURS EN DIRECT')
    expect(w.text()).toContain('Fenêtre visio fermée')
  })

  it('témoin : en direct, l’entrée est offerte', () => {
    const w = apprenant({ enabled: true, status: 'active', window: { is_accessible: true, has_started: true } })

    expect(boutonRejoindre(w)).toBeDefined()
    expect(w.text()).toContain('COURS EN DIRECT')
  })

  it('témoin : dans la fenêtre, avant le démarrage, l’entrée reste offerte comme avant', () => {
    const w = apprenant({ enabled: true, status: 'programmee', window: { is_accessible: true, has_started: false, can_start: true } })

    expect(boutonRejoindre(w)).toBeDefined()
  })
})

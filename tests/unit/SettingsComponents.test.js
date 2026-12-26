/** Tests de rendu/interaction des composants de paramètres enseignant (#H11 ≤300). */
import { mount } from '@vue/test-utils'
import { describe, it, expect, vi } from 'vitest'

// front#914 : la section lit les rappels de séance sur le serveur au montage.
vi.mock('@/services/api', () => ({ default: { get: () => Promise.resolve({ success: true, data: { rappels_de_seance: true } }) } }))
import SettingsPersonalInfo from '@/components/teacher/SettingsPersonalInfo.vue'
import SettingsNotifications from '@/components/teacher/SettingsNotifications.vue'

describe('SettingsPersonalInfo (#H11)', () => {
  it('affiche nom complet, email et libellé de rôle', () => {
    const w = mount(SettingsPersonalInfo, {
      props: { user: { nom: 'Dupont', prenom: 'Marie', email: 'm@e.com' }, roleLabel: 'Enseignant' },
    })
    expect(w.findAll('.info-item')).toHaveLength(3)
    expect(w.text()).toContain('Dupont')
    expect(w.text()).toContain('m@e.com')
    expect(w.text()).toContain('Enseignant')
  })
})

describe('SettingsNotifications (#H11)', () => {
  it('émet save et met à jour le v-model au changement', async () => {
    const w = mount(SettingsNotifications, {
      props: { emailNotifications: true },
    })
    const first = w.findAll('input[type="checkbox"]')[0]
    await first.setValue(false)
    expect(w.emitted('update:emailNotifications')[0]).toEqual([false])
    expect(w.emitted('save')).toBeTruthy()
  })
})

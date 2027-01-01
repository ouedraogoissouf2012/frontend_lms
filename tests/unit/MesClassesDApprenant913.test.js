/**
 * #913 (F3) — « Mes classes » dans Mes Cours : chaque classe rendue par le serveur mène à SA fiche, par l'id qu'il a
 * rendu (espace source de l'école) ; rien ne s'affiche sans classe ; un échec se dit, sans texte du serveur.
 */
import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const lireMesClasses = vi.fn()
vi.mock('@/services/ficheDeClasse', () => ({ lireMesClasses: (...a) => lireMesClasses(...a), lireFicheDeClasse: vi.fn() }))

import MesClassesDApprenant from '@/components/student/MesClassesDApprenant.vue'

const monter = async () => {
  const w = mount(MesClassesDApprenant, {
    global: { stubs: { RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' } } },
  })
  await flushPromises()
  return w
}

beforeEach(() => { lireMesClasses.mockReset() })

describe('#913 — Mes classes', () => {
  it('une carte par classe, vers sa fiche', async () => {
    lireMesClasses.mockResolvedValue([{ id: 21, libelle: 'Terminale D2' }, { id: 9101, libelle: '6e A KLASSCI' }])
    const w = await monter()
    expect(w.find('h2').text()).toBe('Mes classes')
    const liens = w.findAll('a')
    expect(liens.map((a) => a.find('.mes-classes-nom').text())).toEqual(['Terminale D2', '6e A KLASSCI'])
    expect(liens.map((a) => JSON.parse(a.attributes('data-to')))).toEqual([
      { name: 'student-classe-fiche', params: { id: '21' } },
      { name: 'student-classe-fiche', params: { id: '9101' } },
    ])
  })

  it('aucune classe : rien n’est affiché', async () => {
    lireMesClasses.mockResolvedValue([])
    const w = await monter()
    expect(w.find('[data-test="mes-classes"]').exists()).toBe(false)
  })

  it('un échec se dit par le message du catalogue, jamais le texte du serveur', async () => {
    lireMesClasses.mockRejectedValue(Object.assign(new Error('boom serveur'), { response: { status: 500, data: { message: 'SQLSTATE' } } }))
    const w = await monter()
    expect(w.find('.mes-classes-erreur').text()).not.toContain('SQLSTATE')
    expect(w.find('.mes-classes-erreur').text()).not.toBe('')
  })
})

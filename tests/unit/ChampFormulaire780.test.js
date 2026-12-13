/**
 * #780 (règles R1 et R2) — un champ de formulaire : libellé, aide, règle, compteur et erreur, RELIÉS à la saisie.
 * La saisie (input, textarea, select) est fournie par l'écran, par une fente à portée qui reçoit l'id, la liste
 * `aria-describedby` et l'état invalide : le composant ne réécrit aucun contrôle natif.
 */
import { describe, it, expect } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import ChampFormulaire from '@/components/ui/ChampFormulaire.vue'

const zoneDeTexte = (p) => h('textarea', { id: p.id, 'aria-describedby': p.decritPar, 'aria-invalid': p.invalide ? 'true' : 'false' })

function monter(props = {}) {
  return mount(ChampFormulaire, { props: { id: 'motif', etiquette: 'Motif du refus', ...props }, slots: { default: zoneDeTexte } })
}

describe('#780 — ChampFormulaire', () => {
  it('le libellé désigne la saisie fournie par l’écran', () => {
    const w = monter()

    expect(w.find('label').text()).toBe('Motif du refus')
    expect(w.find('label').attributes('for')).toBe('motif')
    expect(w.find('textarea').attributes('id')).toBe('motif')
  })

  it('aide, règle et erreur sont reliées à la saisie, dans l’ordre de lecture', () => {
    const w = monter({ aide: 'Le demandeur le lira.', regle: '10 caractères au moins.', erreur: 'Trop court.' })
    const decrit = w.find('textarea').attributes('aria-describedby').split(' ')

    expect(decrit).toEqual(['motif-aide', 'motif-regle', 'motif-erreur'])
    expect(decrit.map((id) => w.find(`#${id}`).text())).toEqual(['Le demandeur le lira.', '10 caractères au moins.', 'Trop court.'])
  })

  it('la région d’erreur est là DÈS le montage, vide et reliée : une erreur écrite plus tard se lit avec le champ', () => {
    const w = monter()

    expect(w.find('#motif-erreur').exists()).toBe(true)
    expect(w.find('#motif-erreur').text()).toBe('')
    expect(w.find('textarea').attributes('aria-describedby')).toBe('motif-erreur')
    expect(w.find('textarea').attributes('aria-invalid')).toBe('false')
  })

  it('une erreur marque la saisie invalide et s’affiche SOUS elle', async () => {
    const w = monter()
    await w.setProps({ erreur: 'Un motif de quelques mots évitera un second dossier identique.' })
    const ordre = [...w.element.querySelectorAll('textarea, #motif-erreur')].map((n) => n.id)

    expect(w.find('textarea').attributes('aria-invalid')).toBe('true')
    expect(w.find('#motif-erreur').text()).toBe('Un motif de quelques mots évitera un second dossier identique.')
    expect(ordre).toEqual(['motif', 'motif-erreur'])
  })

  it('le compteur s’affiche, sans être annoncé à chaque frappe (ni région vivante, ni description)', () => {
    const w = monter({ regle: '10 caractères au moins.', compteur: '3 caractères' })
    const compteur = w.find('.champ__compteur')

    expect(compteur.text()).toBe('3 caractères')
    expect(compteur.attributes('aria-live')).toBeUndefined()
    expect(w.find('textarea').attributes('aria-describedby')).toBe('motif-regle motif-erreur')
  })

  it('sans id donné, il en forge un utilisable en sélecteur CSS, partagé par le libellé et la saisie', () => {
    const w = mount(ChampFormulaire, { props: { etiquette: 'Nom' }, slots: { default: zoneDeTexte } })
    const id = w.find('textarea').attributes('id')

    expect(id).toMatch(/^[\w-]+$/)
    expect(w.find('label').attributes('for')).toBe(id)
    expect(w.find(`#${id}-erreur`).exists()).toBe(true)
  })
})

/**
 * Test de rendu EnseignantCard (#G1 ≤300) : affichage du nom et de l'adresse e-mail, émission de `view` au clic.
 *
 * #869 (recette du 22/12) : ENS08 — les affectations dites UNE fois, accordées (« 1 matière · 2 classes ») ;
 * ENS07 — le statut du COMPTE à part (invitation en attente ou compte activé), rien quand il n'est pas mesuré ;
 * « Gérer les affectations » près de « Voir détails », qui émet `affecter` sans ouvrir la fiche.
 */
import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import EnseignantCard from '@/components/admin/EnseignantCard.vue'

const enseignant = {
  id: 1,
  nom: 'Zoé',
  prenom: 'Prof',
  email: 'zoe@e.com',
  telephone: '0102030405',
  klassci_id: 'K-42',
  matieres: [{ id: 11, classes: [{ id: 100 }, { id: 101 }] }],
}

const monter = (props) => mount(EnseignantCard, { props: { enseignant, ...props } })

describe('EnseignantCard (#G1)', () => {
  it('affiche le nom, l’adresse e-mail et le téléphone', () => {
    const w = monter()
    expect(w.find('.enseignant-name').text()).toBe('Zoé Prof')
    expect(w.find('.enseignant-email').text()).toBe('zoe@e.com')
    expect(w.text()).toContain('0102030405')
  })

  it('sans adresse : « Adresse e-mail non disponible » (#869, ENS02)', () => {
    const w = monter({ enseignant: { id: 2, nom: 'Sans', matieres: [] } })
    expect(w.find('.enseignant-email').text()).toBe('Adresse e-mail non disponible')
  })

  it('émet view avec l\'enseignant au clic sur la carte', async () => {
    const w = monter()
    await w.find('.enseignant-card').trigger('click')
    expect(w.emitted('view')[0][0]).toMatchObject({ id: 1, nom: 'Zoé' })
  })
})

describe('#869 — ENS08 : les affectations dites une fois, accordées', () => {
  it('« 1 matière · 2 classes », une seule fois sur la carte', () => {
    const w = monter()
    expect(w.find('[data-test="resume-affectations"]').text()).toContain('1 matière · 2 classes')
    expect(w.text().match(/\d+ matières?/g)).toHaveLength(1)
    expect(w.text().match(/\d+ classes?/g)).toHaveLength(1)
  })

  it('« Aucune affectation » pour un enseignant sans matière ni classe', () => {
    const w = monter({ enseignant: { id: 2, nom: 'Sans', prenom: 'Cours', matieres: [] } })
    expect(w.find('[data-test="resume-affectations"]').text()).toContain('Aucune affectation')
  })
})

describe('#869 — ENS07 : le compte n’est pas l’affectation', () => {
  it('compte en attente : « Invitation en attente d’activation »', () => {
    const w = monter({ enseignant: { ...enseignant, activation_en_attente: true } })
    expect(w.find('[data-test="statut-compte"]').text()).toContain('Invitation en attente d’activation')
  })

  it('compte activé : « Compte activé »', () => {
    const w = monter({ enseignant: { ...enseignant, activation_en_attente: false } })
    expect(w.find('[data-test="statut-compte"]').text()).toContain('Compte activé')
  })

  it('statut non mesuré (école KLASSCI, lecture en échec) : rien n’est dit', () => {
    expect(monter().find('[data-test="statut-compte"]').exists()).toBe(false)
    expect(monter({ enseignant: { ...enseignant, activation_en_attente: null } }).find('[data-test="statut-compte"]').exists()).toBe(false)
  })
})

describe('#869 — « Gérer les affectations » près de « Voir détails »', () => {
  it('offert seulement quand la page le permet (`gerable`)', () => {
    expect(monter().find('[data-test="gerer-affectations"]').exists()).toBe(false)
    const w = monter({ gerable: true })
    expect(w.find('[data-test="gerer-affectations"]').text()).toBe('Gérer les affectations')
    expect(w.find('.carte-actions').text()).toContain('Voir détails')
  })

  it('émet `affecter` avec l’enseignant, sans ouvrir la fiche', async () => {
    const w = monter({ gerable: true })
    await w.find('[data-test="gerer-affectations"]').trigger('click')
    expect(w.emitted('affecter')[0][0]).toMatchObject({ id: 1 })
    expect(w.emitted('view')).toBeUndefined()
  })

  it('la carte du compte qu’on vient de créer est mise en évidence', () => {
    expect(monter({ enEvidence: true }).classes()).toContain('carte-en-evidence')
    expect(monter().classes()).not.toContain('carte-en-evidence')
  })
})

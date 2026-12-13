/**
 * #778 : le gabarit partagé des formulaires — FormPage (la page), FormGrid (la grille des champs), et la taille
 * `formulaire` de la modale. La largeur elle-même est jugée par la garde (formulairesPleineLargeur.test.js) et, au
 * rendu réel, par l'E2E (e2e/formulaires.mjs) : jsdom ne calcule aucune mise en page.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { compileStyle, parse } from '@vue/compiler-sfc'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import FormGrid from '@/components/ui/FormGrid.vue'
import FormPage from '@/components/ui/FormPage.vue'
import Modal from '@/components/ui/Modal.vue'

afterEach(() => {
  document.body.style.overflow = ''
  document.body.innerHTML = ''
})

describe('#778 — FormGrid', () => {
  it('rend ses champs dans une grille, colonne minimale par défaut', () => {
    const w = mount(FormGrid, { slots: { default: '<label>Nom</label><input id="n" />' } })
    expect(w.classes()).toContain('form-grid')
    expect(w.find('#n').exists()).toBe(true)
    expect(w.attributes('style') ?? '').not.toContain('--form-grid-colonne-min')
  })

  it('accepte une colonne minimale plus étroite pour une grille dense (créneaux, disponibilités)', () => {
    const w = mount(FormGrid, { props: { colonneMin: '9rem' } })
    expect(w.attributes('style')).toContain('--form-grid-colonne-min: 9rem')
  })

  it('borne le nombre de colonnes en grand écran (deux pour la connexion), entre 1 et 6', () => {
    expect(mount(FormGrid, { props: { colonnes: 2 } }).attributes('style')).toContain('--form-grid-colonnes: 2')
    const { validator } = FormGrid.props.colonnes
    expect([1, 2, 6].every(validator)).toBe(true)
    expect([0, 7, 2.5].some(validator)).toBe(false)
  })

  it('refuse une colonne minimale qui n’est pas une longueur CSS simple', () => {
    const { validator } = FormGrid.props.colonneMin
    expect(['9rem', '12.5rem', '200px', '20ch'].every(validator)).toBe(true)
    expect(['', '9', 'calc(1px)', '10rem; color: red', '-2rem'].some(validator)).toBe(false)
  })
})

describe('#778 — FormGrid : l’écart de la grille fait foi', () => {
  // La feuille RÉELLE de FormGrid, compilée comme Vite la compile (scoped) : jsdom n'applique pas les styles.
  const fichier = resolve(__dirname, '../../src/components/ui/FormGrid.vue')
  const { descriptor } = parse(readFileSync(fichier, 'utf8'), { filename: fichier })
  const css = descriptor.styles
    .map((st) => compileStyle({ source: st.content, id: 'data-v-t', scoped: st.scoped, filename: fichier }).code)
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '') // un commentaire (qui cite `.form-group { … }`) n'est pas une règle
  const regle = css.match(/([^{}]+)\{([^{}]*margin-block:\s*0[^{}]*)\}/)

  it('les marges verticales des enfants directs sont neutralisées (sinon elles doublent l’écart de la grille)', () => {
    expect(regle, css).not.toBeNull()
    // Enfant DIRECT du contenu de fente : un libellé imbriqué garde ses marges.
    expect(regle[1]).toMatch(/>\s*\[data-v-t-s\]\s*$/)
  })

  it('la règle bat celle d’un écran (`.form-group[data-v-…]`, deux sélecteurs simples) quel que soit l’ordre des feuilles', () => {
    const selecteursSimples = (sel) => (sel.match(/\.[\w-]+|\[[^\]]+\]/g) ?? []).length
    expect(selecteursSimples(regle[1].trim())).toBeGreaterThan(selecteursSimples('.form-group[data-v-ecran]'))
  })
})

describe('#778 — FormPage', () => {
  it('page de l’application : titre h1, sous-titre, corps', () => {
    const w = mount(FormPage, { props: { titre: 'Rejoindre une classe', sousTitre: 'Entrez le code.' }, slots: { default: '<form id="f" />' } })
    expect(w.classes()).toEqual(expect.arrayContaining(['form-page', 'form-page--page']))
    expect(w.find('h1').text()).toBe('Rejoindre une classe')
    expect(w.find('.form-page__sous-titre').text()).toBe('Entrez le code.')
    expect(w.find('.form-page__corps #f').exists()).toBe(true)
  })

  it('sans titre : aucun en-tête vide', () => {
    const w = mount(FormPage, { slots: { default: '<form />' } })
    expect(w.find('.form-page__entete').exists()).toBe(false)
  })

  it('variante publique : un bandeau de marque au-dessus du corps, qui porte le titre', () => {
    const w = mount(FormPage, { props: { variante: 'publique', titre: 'LMS', sousTitre: 'Connectez-vous à votre compte' }, slots: { default: '<form />' } })
    expect(w.classes()).toContain('form-page--publique')
    const bandeau = w.find('.form-page__bandeau')
    expect(bandeau.exists()).toBe(true)
    expect(bandeau.find('h1').text()).toBe('LMS')
    expect(bandeau.element.compareDocumentPosition(w.find('.form-page__corps').element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('le chapeau se lit entre le titre et le sous-titre, dans le bandeau comme dans l’en-tête (#788 : le compte visé)', () => {
    for (const variante of ['publique', 'page']) {
      const w = mount(FormPage, {
        props: { variante, titre: 'Choisir un mot de passe', sousTitre: 'Ce lien ne sert qu’une fois.' },
        slots: { chapeau: '<p data-test="apercu">Votre compte enseignant.</p>', default: '<form />' },
      })
      const enTete = w.find('header')
      expect(enTete.findAll('h1, .form-page__chapeau, .form-page__sous-titre').map((n) => n.text()))
        .toEqual(['Choisir un mot de passe', 'Votre compte enseignant.', 'Ce lien ne sert qu’une fois.'])
    }
  })

  it('sans chapeau : aucun conteneur vide ; un chapeau seul suffit à faire paraître l’en-tête', () => {
    expect(mount(FormPage, { props: { titre: 'T' } }).find('.form-page__chapeau').exists()).toBe(false)
    expect(mount(FormPage, { slots: { chapeau: '<p>Seul</p>' } }).find('.form-page__entete .form-page__chapeau').text()).toBe('Seul')
  })

  it('refuse une variante inconnue', () => {
    const { validator } = FormPage.props.variante
    expect(validator('page') && validator('publique')).toBe(true)
    expect(validator('carte')).toBe(false)
  })

  it('zone d’actions : le message est COLLÉ aux actions, la dangereuse est à part des autres', () => {
    const w = mount(FormPage, {
      slots: {
        default: '<p>corps</p>',
        actions: '<button id="ok">Enregistrer</button>',
        danger: '<button id="suppr">Supprimer</button>',
        message: '<span id="msg">Enregistré.</span>',
      },
    })
    const zone = w.find('.form-page__actions')
    expect(zone.find('#ok').exists() && zone.find('#msg').exists()).toBe(true)
    expect(zone.find('.form-page__danger #suppr').exists()).toBe(true)
    expect(zone.find('.form-page__principales #suppr').exists()).toBe(false)
    expect(zone.find('.form-page__message').attributes('aria-live')).toBe('polite')
  })

  it('sans action ni message : aucune zone d’actions vide', () => {
    expect(mount(FormPage, { slots: { default: '<form />' } }).find('.form-page__actions').exists()).toBe(false)
  })
})

describe('#778 — Modal size="formulaire"', () => {
  it('la taille formulaire est reconnue, et les autres tailles restent', () => {
    const taille = (size) => mount(Modal, { props: { modelValue: true, size } }).find('.modal-container').classes()
    expect(taille('formulaire')).toContain('modal-formulaire')
    expect(taille('sm')).toContain('modal-sm')
    expect(Modal.props.size.validator('formulaire')).toBe(true)
  })
})

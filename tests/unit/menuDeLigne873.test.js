/**
 * #873 (recette du 22/12, T60) — les actions du tableau Utilisateurs : UN menu de ligne par compte.
 *
 * - Le bouton nomme le compte (« Actions pour <nom> ») : au clavier et au lecteur d'écran, on sait quelle ligne il ouvre.
 * - Le menu (`role="menu"`) est rendu dans <body>, en position fixe, pour qu'aucun cadre (`overflow: hidden` de la
 *   table) ne le coupe ; sa place dans la fenêtre est calculée par `placerMenu` (tests/unit/placerMenu873.test.js).
 * - Clavier (motif « menu button » de l'APG) : à l'ouverture le focus va au 1er élément ; flèches, Début et Fin ;
 *   Échap ferme et rend le focus au bouton ; Tab ferme et rend le focus au bouton (la tabulation continue de là).
 * - Le nom et l'adresse passent à la ligne au lieu de pousser la colonne « Actions » hors du cadre à 1 280 px.
 *
 * jsdom ne calcule pas une mise en page : ces tests figent le CONTRAT ; l'E2E mesure le rendu et la touche Entrée
 * (e2e/parcours-actions-utilisateurs.mjs).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import UsersTable from '@/components/admin/UsersTable.vue'

const LIEN = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const COMPTES = [
  { _uid: 'etu-42', lms_id: 42, name: 'Aya Kouassi', email: 'aya@e.test', role: 'etudiant' },
  { _uid: 'ens-8', name: 'Ali Traoré', email: 'ali@e.test', role: 'enseignant' },
]

let w = null
const monter = () => {
  w = mount(UsersTable, {
    props: { users: COMPTES, totalPages: 1, filteredCount: 2 },
    attachTo: document.body,
    global: { stubs: { RouterLink: LIEN } },
  })
  return w
}
afterEach(() => {
  w?.unmount()
  w = null
  document.body.innerHTML = ''
})

const boutons = () => w.findAll('[aria-haspopup="menu"]')
const menus = () => [...document.body.querySelectorAll('[role="menu"]')]
const elements = () => [...document.body.querySelectorAll('[role="menuitem"]')]
const textes = () => elements().map((e) => e.textContent.trim())
const touche = async (cible, key) => {
  cible.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  await nextTick()
  await nextTick()
}
const ouvrir = async (i) => {
  await boutons()[i].trigger('click')
  await nextTick()
}

describe('#873 — un menu de ligne qui nomme son compte', () => {
  it('chaque ligne a UN bouton de menu, fermé, dont le nom accessible dit le compte', () => {
    monter()
    expect(boutons().map((b) => [b.element.tagName, b.attributes('type'), b.attributes('aria-label'), b.attributes('aria-expanded')]))
      .toEqual([
        ['BUTTON', 'button', 'Actions pour Aya Kouassi', 'false'],
        ['BUTTON', 'button', 'Actions pour Ali Traoré', 'false'],
      ])
    expect(menus()).toHaveLength(0)
  })

  it('un clic ouvre le menu de CETTE ligne, relié à son bouton, sans ouvrir la fiche par la ligne', async () => {
    monter()
    await ouvrir(0)

    const bouton = boutons()[0]
    expect(menus()).toHaveLength(1)
    expect(bouton.attributes('aria-expanded')).toBe('true')
    expect(bouton.attributes('aria-controls')).toBe(menus()[0].id)
    expect(menus()[0].getAttribute('aria-labelledby')).toBe(bouton.attributes('id'))
    expect(textes()).toEqual(['Voir le compte', 'Fiche de l’apprenant'])
    expect(document.body.querySelector('[data-test="fiche-eleve"]').getAttribute('href')).toBe('/eleves/42')
    expect(w.emitted('select')).toBeUndefined()
  })

  it('un enseignant : seulement « Voir le compte » (pas de fiche d’apprenant)', async () => {
    monter()
    await ouvrir(1)
    expect(textes()).toEqual(['Voir le compte'])
  })

  it('« Voir le compte » ouvre la fiche du BON compte et ferme le menu', async () => {
    monter()
    await ouvrir(1)
    elements()[0].click()
    await nextTick()

    expect(w.emitted('select')).toEqual([[COMPTES[1]]])
    expect(menus()).toHaveLength(0)
    expect(boutons()[1].attributes('aria-expanded')).toBe('false')
  })

  it('le menu est rendu hors du tableau (dans <body>), au-dessus de la page', async () => {
    monter()
    await ouvrir(0)
    expect(w.find('[role="menu"]').exists()).toBe(false)
    expect(menus()[0].parentElement).toBe(document.body)
  })
})

describe('#873 — le menu de ligne au clavier', () => {
  it('à l’ouverture, le focus va au 1er élément ; flèches (en boucle), Début et Fin le déplacent', async () => {
    monter()
    await ouvrir(0)
    const [voir, fiche] = elements()
    expect(document.activeElement).toBe(voir)

    await touche(voir, 'ArrowDown')
    expect(document.activeElement).toBe(fiche)
    await touche(fiche, 'ArrowDown')
    expect(document.activeElement).toBe(voir)
    await touche(voir, 'ArrowUp')
    expect(document.activeElement).toBe(fiche)
    await touche(fiche, 'Home')
    expect(document.activeElement).toBe(voir)
    await touche(voir, 'End')
    expect(document.activeElement).toBe(fiche)
  })

  it('Flèche bas sur le bouton ouvre le menu sur le 1er élément ; Flèche haut, sur le dernier', async () => {
    monter()
    await touche(boutons()[0].element, 'ArrowDown')
    expect(document.activeElement).toBe(elements()[0])
    await touche(elements()[0], 'Escape')
    await touche(boutons()[0].element, 'ArrowUp')
    expect(document.activeElement).toBe(elements()[1])
  })

  it('Échap ferme le menu et rend le focus au bouton de la ligne', async () => {
    monter()
    await ouvrir(1)
    await touche(elements()[0], 'Escape')

    expect(menus()).toHaveLength(0)
    expect(document.activeElement).toBe(boutons()[1].element)
    expect(boutons()[1].attributes('aria-expanded')).toBe('false')
  })

  it('Tab ferme le menu et rend le focus au bouton (la tabulation continue de la ligne)', async () => {
    monter()
    await ouvrir(0)
    await touche(elements()[0], 'Tab')

    expect(menus()).toHaveLength(0)
    expect(document.activeElement).toBe(boutons()[0].element)
  })

  it('un appui ailleurs ferme le menu ; un seul menu est ouvert à la fois', async () => {
    monter()
    await ouvrir(0)
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(menus()).toHaveLength(0)

    await ouvrir(0)
    boutons()[1].element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await ouvrir(1)
    expect(menus()).toHaveLength(1)
    expect(menus()[0].getAttribute('aria-labelledby')).toBe(boutons()[1].attributes('id'))
  })

  it('démonté ouvert, le menu ne reste pas dans <body>', async () => {
    monter()
    await ouvrir(0)
    w.unmount()
    w = null
    expect(menus()).toHaveLength(0)
  })
})

describe('#873 — à 1 280 px, le nom et l’adresse passent à la ligne', () => {
  const style = readFileSync(resolve(process.cwd(), 'src/components/admin/UsersTable.vue'), 'utf8').split('<style')[1] ?? ''
  const regle = (selecteur) => style.match(new RegExp(`\\n${selecteur.replace('.', '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? ''

  it('le nom n’est plus maintenu sur une seule ligne', () => {
    expect(regle('.user-name')).not.toMatch(/white-space:\s*nowrap/)
  })

  it('l’adresse, un seul « mot », peut être coupée pour tenir dans sa colonne', () => {
    expect(regle('.user-email')).toMatch(/overflow-wrap:\s*anywhere/)
  })
})

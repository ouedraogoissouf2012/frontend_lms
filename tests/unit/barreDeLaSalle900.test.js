/**
 * #900 — la barre du haut de la salle de visio, sortie de VisioRoom dans BarreDeLaSalle.
 *
 * Au téléphone (390 px), la barre écrasait « Arrêter l'enregistrement » et « Quitter le cours » sur une seule ligne :
 * textes coupés, « Quitter » sorti de l'écran. Les commandes forment désormais un groupe (`.visio-room__commandes`)
 * qui, sous 640 px, passe sur sa propre ligne, pleine largeur, chaque bouton d'au moins 44 px de haut, son texte
 * libre d'aller à la ligne. La mise en page se MESURE en E2E (e2e/parcours-barre-de-la-salle.mjs) ; ici : la structure,
 * les événements, et la règle du téléphone telle qu'elle est écrite dans la feuille du composant.
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import BarreDeLaSalle from '@/components/visio/BarreDeLaSalle.vue'

const SOURCE = readFileSync(resolve(__dirname, '../../src/components/visio/BarreDeLaSalle.vue'), 'utf8')
const SOURCE_SALLE = readFileSync(resolve(__dirname, '../../src/components/visio/VisioRoom.vue'), 'utf8')

const monter = (props = {}) => mount(BarreDeLaSalle, {
  props: { enregistrementEnCours: true, peutCommander: true, enregistre: true, desactive: false, libelle: "Arrêter l'enregistrement", ...props },
})

/** Le bloc d'une media query, accolades équilibrées. */
function blocDeLaRequete(source, requete) {
  const debut = source.indexOf(requete)
  if (debut < 0) return ''
  let profondeur = 0
  for (let i = source.indexOf('{', debut); i < source.length; i++) {
    if (source[i] === '{') profondeur++
    if (source[i] === '}' && --profondeur === 0) return source.slice(debut, i + 1)
  }
  return ''
}

/** Les déclarations d'un sélecteur dans un bloc (première occurrence). */
function declarations(bloc, selecteur) {
  const debut = bloc.indexOf(`${selecteur} {`)
  if (debut < 0) return ''
  const ouverture = bloc.indexOf('{', debut)
  return bloc.slice(ouverture + 1, bloc.indexOf('}', ouverture))
}

describe('#900 — BarreDeLaSalle : structure et événements', () => {
  it('le titre, l’état d’enregistrement, puis les deux commandes groupées', () => {
    const w = monter()
    expect(w.find('.visio-room__bar .visio-room__title').text()).toBe('Visioconférence en cours')
    expect(w.find('.visio-room__recording').text()).toBe('Enregistrement en cours')
    const commandes = w.findAll('.visio-room__commandes > button')
    expect(commandes.map((b) => b.text())).toEqual(["Arrêter l'enregistrement", 'Quitter le cours'])
    expect(commandes[0].classes()).toEqual(expect.arrayContaining(['visio-room__record', 'visio-room__record--active']))
    expect(commandes[1].classes()).toContain('visio-room__leave')
  })

  it('sans enregistrement ni droit de commande : ni état, ni bouton d’enregistrement ; Quitter reste', () => {
    const w = monter({ enregistrementEnCours: false, peutCommander: false })
    expect(w.find('.visio-room__recording').exists()).toBe(false)
    expect(w.find('.visio-room__record').exists()).toBe(false)
    expect(w.find('.visio-room__commandes .visio-room__leave').text()).toBe('Quitter le cours')
  })

  it('les gestes remontent : basculer, quitter ; désactivé, le bouton ne remonte rien', async () => {
    const w = monter()
    await w.find('.visio-room__record').trigger('click')
    await w.find('.visio-room__leave').trigger('click')
    expect(w.emitted('basculer')).toHaveLength(1)
    expect(w.emitted('quitter')).toHaveLength(1)
    const d = monter({ desactive: true })
    expect(d.find('.visio-room__record').attributes('disabled')).toBeDefined()
  })

  it('VisioRoom monte la barre au lieu de la porter elle-même', () => {
    expect(SOURCE_SALLE).toContain('<BarreDeLaSalle')
    expect(SOURCE_SALLE).not.toContain('class="visio-room__bar"')
  })
})

describe('#900 — au téléphone (≤ 640 px), la règle écrite dans la feuille du composant', () => {
  const telephone = blocDeLaRequete(SOURCE, '@media (max-width: 640px)')

  it('la barre passe à la ligne', () => {
    expect(declarations(telephone, '.visio-room__bar')).toMatch(/flex-wrap:\s*wrap/)
  })

  it('les commandes prennent leur propre ligne, pleine largeur', () => {
    expect(declarations(telephone, '.visio-room__commandes')).toMatch(/flex-basis:\s*100%/)
  })

  it('chaque bouton : au moins 44 px de haut, une part égale de la ligne, le texte peut aller à la ligne', () => {
    const boutons = declarations(telephone, '.visio-room__commandes > button')
    expect(boutons).toMatch(/min-height:\s*44px/)
    expect(boutons).toMatch(/flex:\s*1 1 0/)
    expect(boutons).toMatch(/white-space:\s*normal/)
  })
})

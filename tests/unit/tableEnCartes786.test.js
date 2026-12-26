/**
 * #786 / #787 (2e partie) — au téléphone, chaque ligne des tableaux des matières et des comptes devient une CARTE.
 *
 * La règle mobile globale `table { min-width: 600px !important }` (src/assets/styles/mobile/_tables.css, #767) gardait
 * ces tableaux à 600 px dans un écran de 390 : « Modifier » démarrait hors de l'écran (matières) ; le rôle, le statut
 * et les actions étaient coupés (comptes). Elle n'est PAS touchée : une feuille opt-in, `.table-en-cartes`
 * (src/assets/styles/mobile/_table-en-cartes.css), la lève localement, comme `.appel-table` (SeanceAppelAction.vue).
 *
 * jsdom ne calcule pas une mise en page : ces tests figent le CONTRAT (la classe, les libellés des cartes, les rôles qui
 * gardent la sémantique de tableau) ; l'E2E mesure le rendu (e2e/cartes-au-telephone.mjs).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import MatieresTable from '@/components/admin/MatieresTable.vue'
import UsersTable from '@/components/admin/UsersTable.vue'

const lireSource = (chemin) => readFileSync(resolve(process.cwd(), chemin), 'utf8')

const MATIERES = [
  {
    id: 1, nom: 'Mathématiques', coefficient: 4, edition: { libelle: 'Mathématiques' },
    combinaisons: [{ filiere: { nom: 'Scientifique' }, niveau: { nom: '6e' } }],
  },
]
const COMPTES = [{ _uid: 'ens-1', name: 'Prof', email: 'p@e.com', role: 'enseignant', classe_nom: '6e A', activation_en_attente: false }]

const matieres = () => mount(MatieresTable, { props: { matieres: MATIERES, modifiable: true } })
const comptes = () => mount(UsersTable, { props: { users: COMPTES, totalPages: 1, filteredCount: 1 } })

/**
 * Chaque cellule de la 1re ligne : la 1re (le nom, titre de la carte) et la dernière (les actions) sans libellé ; chaque
 * autre porte `data-libelle` égal au texte de SON en-tête. Le libellé de la carte ne peut pas dériver de la colonne.
 */
function libellesDesCartes(w) {
  const entetes = w.findAll('thead th').map((th) => th.text().trim())
  const cellules = w.findAll('tbody tr')[0].findAll('td')
  return cellules.map((td, i) => ({ entete: entetes[i], libelle: td.attributes('data-libelle') }))
}

function rolesDeTableau(w) {
  return {
    table: w.find('table').attributes('role'),
    groupes: w.findAll('thead, tbody').map((g) => g.attributes('role')),
    lignes: w.findAll('tr').map((tr) => tr.attributes('role')),
    entetes: w.findAll('th').map((th) => th.attributes('role')),
    cellules: w.findAll('td').map((td) => td.attributes('role')),
  }
}

const ROLES_ATTENDUS = (nLignes, nEntetes, nCellules) => ({
  table: 'table',
  groupes: ['rowgroup', 'rowgroup'],
  lignes: Array(nLignes).fill('row'),
  entetes: Array(nEntetes).fill('columnheader'),
  cellules: Array(nCellules).fill('cell'),
})

describe('#786 — les matières, en cartes au téléphone', () => {
  it('le tableau porte la classe opt-in `table-en-cartes`', () => {
    expect(matieres().find('table').classes()).toContain('table-en-cartes')
  })

  it('chaque cellule libellée porte le texte de son en-tête ; le nom et les actions sans libellé', () => {
    expect(libellesDesCartes(matieres())).toEqual([
      { entete: 'Matière', libelle: undefined },
      { entete: 'Filière(s)', libelle: 'Filière(s)' },
      { entete: 'Niveaux d’étude', libelle: 'Niveaux d’étude' },
      { entete: 'Coefficient', libelle: 'Coefficient' },
      { entete: 'Actions', libelle: undefined },
    ])
  })

  it('« Modifier » est dans la cellule des actions, la dernière de la carte', () => {
    const cellules = matieres().findAll('tbody tr')[0].findAll('td')
    expect(cellules.at(-1).find('[data-test="modifier-matiere"]').exists()).toBe(true)
  })

  it('les rôles explicites gardent la sémantique de tableau quand `display` change', () => {
    expect(rolesDeTableau(matieres())).toEqual(ROLES_ATTENDUS(2, 5, 5))
  })
})

describe('#787 — les comptes, en cartes au téléphone', () => {
  it('le tableau porte la classe opt-in `table-en-cartes`, avec sa barre de tri (`table-en-cartes--tri`)', () => {
    const classes = comptes().find('table').classes()
    expect(classes).toContain('table-en-cartes')
    expect(classes).toContain('table-en-cartes--tri')
  })

  it('chaque cellule libellée porte le texte de son en-tête ; le nom et les actions sans libellé', () => {
    expect(libellesDesCartes(comptes())).toEqual([
      { entete: 'Nom', libelle: undefined },
      { entete: 'Adresse e-mail', libelle: 'Adresse e-mail' },
      { entete: 'Rôle', libelle: 'Rôle' },
      { entete: 'Classe', libelle: 'Classe' },
      { entete: 'Statut', libelle: 'Statut' },
      { entete: 'Actions', libelle: undefined },
    ])
  })

  it('les rôles explicites gardent la sémantique de tableau quand `display` change', () => {
    expect(rolesDeTableau(comptes())).toEqual(ROLES_ATTENDUS(2, 6, 6))
  })

  it('la colonne Classe n’est plus cachée au téléphone : en carte, la place ne manque plus', () => {
    expect(lireSource('src/components/admin/UsersTable.vue')).not.toMatch(/nth-child\(4\)/)
  })
})

describe('#786/#787 — la feuille partagée `.table-en-cartes`', () => {
  it('est importée par mobile-responsive.css, APRÈS la règle globale des tableaux qu’elle lève', () => {
    const feuille = lireSource('src/assets/styles/mobile-responsive.css')
    const tables = feuille.indexOf("@import './mobile/_tables.css';")
    const cartes = feuille.indexOf("@import './mobile/_table-en-cartes.css';")
    expect(tables).toBeGreaterThan(-1)
    expect(cartes).toBeGreaterThan(tables)
  })

  it('lève `min-width` sous 768 px, pour la seule classe opt-in (la règle globale de #767 reste)', () => {
    const css = lireSource('src/assets/styles/mobile/_table-en-cartes.css').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toMatch(/@media \(max-width: 768px\)\s*\{[\s\S]*\.table-en-cartes\s*\{[^}]*min-width:\s*0\s*!important/)
    expect(lireSource('src/assets/styles/mobile/_tables.css')).toMatch(/min-width:\s*600px\s*!important/)
  })
})

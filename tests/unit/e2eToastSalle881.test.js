/**
 * #881 — les constats purs du parcours E2E « un toast ne cache aucune commande de la salle » (e2e/toast-salle.mjs),
 * et son pas dans le flux. Sans toast affiché, ou sans une commande, rien n'est vert.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { COMMANDES, constater, resumer, surfaceCommune } from '../../e2e/toast-salle.mjs'

const r = (top, bottom, left = 10, right = 380) => ({ top, bottom, left, right })
const commandes = (rects) => Object.fromEntries(COMMANDES.map((nom, i) => [nom, rects[i]]))
const DEGAGEES = commandes([r(10, 40, 280, 380), r(50, 90), r(55, 85, 250, 370)])

describe('surfaceCommune', () => {
  it('chevauchement : la surface commune', () => expect(surfaceCommune(r(0, 100), r(50, 150))).toBe(50 * 370))
  it('bord à bord ou séparés : 0', () => {
    expect(surfaceCommune(r(0, 50), r(50, 100))).toBe(0)
    expect(surfaceCommune(r(0, 50, 0, 100), r(0, 50, 200, 300))).toBe(0)
  })
  it('un rectangle absent : 0', () => expect(surfaceCommune(null, r(0, 10))).toBe(0))
})

describe('constater', () => {
  it('le toast sous les commandes : tout vert', () => {
    const c = constater({ toasts: [r(100, 170)], commandes: DEGAGEES })
    expect(c).toHaveLength(1 + COMMANDES.length)
    expect(c.every((x) => x.vert)).toBe(true)
  })
  it('le toast d’avant #881, à 70 px du haut au téléphone : il recouvre le bandeau et Revenir', () => {
    const c = constater({ toasts: [r(70, 150)], commandes: DEGAGEES })
    // « bandeau » seul trouverait d'abord la précondition, qui le nomme aussi.
    expect(c.find((x) => x.libelle.includes('« bandeau')).vert).toBe(false)
    expect(c.find((x) => x.libelle.includes('Revenir')).vert).toBe(false)
    expect(c.find((x) => x.libelle.includes('Quitter')).vert).toBe(true)
  })
  it('aucun toast affiché : la précondition rougit (le reste ne prouverait rien)', () => {
    expect(constater({ toasts: [], commandes: DEGAGEES })[0].vert).toBe(false)
  })
  it('une commande absente : rouge', () => {
    const c = constater({ toasts: [r(100, 170)], commandes: commandes([r(10, 40), null, r(55, 85)]) })
    expect(c.find((x) => x.lu === 'absent').vert).toBe(false)
  })
})

describe('resumer', () => {
  it('vert seulement si chaque taille est lue et verte', () => {
    const ok = { taille: 'telephone', echec: null, constats: constater({ toasts: [r(100, 170)], commandes: DEGAGEES }) }
    expect(resumer([ok]).vert).toBe(true)
    expect(resumer([]).vert).toBe(false)
    expect(resumer([{ ...ok, echec: 'connexion refusée' }]).vert).toBe(false)
    expect(resumer([{ ...ok, constats: [] }]).vert).toBe(false)
  })
})

describe('#881 — le pas du flux E2E', () => {
  const flux = readFileSync(resolve(process.cwd(), '.github/workflows/e2e.yml'), 'utf8')
  const NOM = '- name: Un toast ne cache aucune commande de la salle (#881'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf(NOM))
    expect(etape).toMatch(/^- name: Un toast ne cache aucune commande de la salle \(#881[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-toast-salle.mjs" "$PWD/sortie/jeu.json" "$PWD/mesure/e2e/coupure-visio.php" "$PWD/back" "$PWD/sortie"')
    expect(flux.indexOf(NOM)).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    expect(flux).toContain('cat sortie/toast-salle.md')
    expect(flux).toContain('sortie/toast-salle.json')
  })
})

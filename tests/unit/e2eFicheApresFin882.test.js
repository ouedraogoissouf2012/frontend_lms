/**
 * #882 — les constats purs du parcours E2E « la fiche après la fin de la visio » (e2e/fiche-apres-fin.mjs), et son pas
 * dans le flux. Sans la salle fermée, ou sans fiche lue, rien n'est vert.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { EN_DIRECT, REJOINDRE, TERMINEE, constater, resumer } from '../../e2e/fiche-apres-fin.mjs'

const APRES = { salleFermee: true, texteFiche: `Séance\nVisioconférence\n${TERMINEE}\n`, boutons: ['← Retour', 'Masquer cette séance'] }
const AVANT = { salleFermee: true, texteFiche: `Séance\n${EN_DIRECT}\n${REJOINDRE}`, boutons: ['← Retour', ` ${REJOINDRE} `] }

describe('les textes recopiés sont ceux de la fiche', () => {
  it('SeanceDetailsVisio les porte', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/seances/SeanceDetailsVisio.vue'), 'utf8')
    for (const t of [EN_DIRECT, REJOINDRE, TERMINEE]) expect(source).toContain(t)
  })
})

describe('constater', () => {
  it('la fiche relue : tout vert', () => {
    expect(constater(APRES).every((c) => c.vert)).toBe(true)
  })
  it('la fiche d’avant #882 (encore en direct, Rejoindre) : rouge, sur ces trois constats', () => {
    const c = constater(AVANT)
    expect(c.filter((x) => !x.vert).map((x) => x.lu)).toEqual(['encore affiché', 'encore affiché', 'absent'])
  })
  it('la salle encore ouverte : la précondition rougit', () => {
    expect(constater({ ...APRES, salleFermee: false })[0].vert).toBe(false)
  })
  it('rien de lu : jamais vert par défaut', () => {
    expect(constater({ salleFermee: true, texteFiche: '', boutons: [] }).slice(1).every((c) => !c.vert)).toBe(true)
  })
})

describe('resumer', () => {
  it('vert seulement si chaque taille est lue et verte', () => {
    const ok = { taille: 'telephone', echec: null, constats: constater(APRES) }
    expect(resumer([ok]).vert).toBe(true)
    expect(resumer([]).vert).toBe(false)
    expect(resumer([{ ...ok, echec: 'connexion refusée' }]).vert).toBe(false)
    expect(resumer([{ ...ok, constats: constater(AVANT) }]).vert).toBe(false)
  })
})

describe('#882 — le pas du flux E2E', () => {
  const flux = readFileSync(resolve(process.cwd(), '.github/workflows/e2e.yml'), 'utf8')
  const NOM = '- name: La fiche apres la fin de la visio (#882'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf(NOM))
    expect(etape).toMatch(/^- name: La fiche apres la fin de la visio \(#882[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-fiche-apres-fin.mjs" "$PWD/sortie/jeu.json" "$PWD/mesure/e2e/coupure-visio.php" "$PWD/back" "$PWD/sortie"')
    expect(flux.indexOf(NOM)).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    expect(flux).toContain('cat sortie/fiche-apres-fin.md')
    expect(flux).toContain('sortie/fiche-apres-fin.json')
  })
})

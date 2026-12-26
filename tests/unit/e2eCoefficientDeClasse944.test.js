/**
 * #944 — les constats purs du parcours E2E « le coefficient dans cette classe » (e2e/coefficient-de-classe.mjs), les
 * textes qu'il recopie du produit, et son pas dans le flux. Sans étape atteinte, rien n'est vert.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  ACTION, COEFFICIENT, ENREGISTRER, MATIERE_PONDEREE, MOYENNE_APRES, MOYENNE_AVANT,
  constater, constatsCoefficient, moyenneLue, resumeCoefficient,
} from '../../e2e/coefficient-de-classe.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const VERT = {
  avant: { moyenne: 12, entete: `Rang Élève Moyenne générale Français E2E 944 (coef. 1) ${MATIERE_PONDEREE} (coef. 1) Notes manquantes` },
  liste: { action: true, entetes: 'Matière | Enseignant | Actions' },
  fenetre: { applique: 'Coefficient appliqué : 1, celui de la matière', champ: '' },
  pose: {
    recap: `« ${MATIERE_PONDEREE} » comptera pour 3 dans cette classe, au lieu de 1 (celui de la matière).`,
    statut: 200,
    corps: '{"coefficient":3}',
    annonce: `« ${MATIERE_PONDEREE} » : coefficient 3 dans cette classe.`,
  },
  relu: { applique: 'Coefficient appliqué : 3, propre à cette classe', champ: '3' },
  apres: { moyenne: 10, entete: `Rang Élève Moyenne générale Français E2E 944 (coef. 1) ${MATIERE_PONDEREE} (coef. 3) Notes manquantes` },
}

describe('#944 — la moyenne attendue est celle de la règle du serveur, pas une copie', () => {
  it('16 et 8, coefficients 1 et 1 puis 1 et 3', () => {
    expect(MOYENNE_AVANT).toBe((16 + 8) / 2)
    expect(MOYENNE_APRES).toBe((16 * 1 + 8 * COEFFICIENT) / (1 + COEFFICIENT))
  })

  it('le jeu écrit ces notes, ces coefficients et cette matière', () => {
    const jeu = lire('e2e/coefficient-de-classe.php')
    expect(jeu).toContain(`'${MATIERE_PONDEREE}'`)
    expect(jeu).toContain("'16.00'], [$matiere('Anglais E2E 944', 'E2E-944-AN'), '8.00']")
    expect(jeu).toContain("'coefficient' => 1,")
    expect(jeu).toContain("'coefficient' => null,")
  })
})

describe('#944 — les textes recopiés sont ceux du produit', () => {
  it('l’action de la ligne, la fenêtre et son bouton', () => {
    expect(lire('src/components/classes/ClasseMatieresTab.vue')).toContain(`>${ACTION}<`)
    const fenetre = lire('src/components/classes/ProgrammeCoefficient.vue')
    expect(fenetre).toContain(`>${ENREGISTRER}<`)
    expect(fenetre).toContain('`Coefficient dans cette classe : ${props.ligne?.nom ?? \'\'}`')
  })
})

describe('#944 — les constats', () => {
  it('tout lu comme attendu : VERT', () => {
    const constats = constater(constatsCoefficient(), VERT)
    expect(constats.filter((c) => !c.vert)).toEqual([])
    expect(resumeCoefficient([{ taille: 'grand', echec: null, constats }]).vert).toBe(true)
  })

  it('avant #944 (aucune action sur la ligne) : ROUGE, le bilan seul vert', () => {
    const constats = constater(constatsCoefficient(), { avant: VERT.avant, liste: { ...VERT.liste, action: false } })
    expect(constats.filter((c) => c.vert).map((c) => c.libelle)).toEqual([
      'le bilan avant : 12 de moyenne générale',
      'le bilan avant : la matière pèse 1',
      'ENS12 : toujours ni code ni coefficient dans la liste',
    ])
    expect(resumeCoefficient([{ taille: 'grand', echec: 'aucun bouton', constats }]).vert).toBe(false)
  })

  it('un corps qui renvoie l’enseignant, ou une moyenne inchangée : ROUGE', () => {
    const corps = constater(constatsCoefficient(), { ...VERT, pose: { ...VERT.pose, corps: '{"enseignant_id":null,"coefficient":3}' } })
    expect(corps.find((c) => c.libelle.includes('coefficient SEUL')).vert).toBe(false)
    const inchangee = constater(constatsCoefficient(), { ...VERT, apres: { ...VERT.apres, moyenne: 12 } })
    expect(inchangee.find((c) => c.libelle.includes('bilan après : 10')).vert).toBe(false)
  })

  it('une moyenne affichée se lit en nombre ; « — » n’en est pas une', () => {
    expect(moyenneLue('12/20')).toBe(12)
    expect(moyenneLue('10.5/20')).toBe(10.5)
    expect(moyenneLue('10,5/20')).toBe(10.5)
    expect(moyenneLue('—')).toBeNull()
    expect(moyenneLue('')).toBeNull()
  })

  it('aucun résultat : jamais VERT', () => {
    expect(resumeCoefficient([]).vert).toBe(false)
  })
})

describe('#944 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: Le coefficient dans cette classe (#944'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf(NOM))
    expect(flux.indexOf(NOM)).toBeGreaterThan(-1)
    expect(etape).toMatch(/^- name: Le coefficient dans cette classe \(#944[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/coefficient-de-classe.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/coefficient-de-classe-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-coefficient-de-classe.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/coefficient-de-classe-prepare.json" "$PWD/sortie"')
    expect(flux.indexOf(NOM)).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    expect(flux).toContain('cat sortie/coefficient-de-classe.md')
    expect(flux).toContain('sortie/coefficient-de-classe.json')
    expect(flux).toContain('sortie/coefficient-de-classe-prepare.json')
  })
})

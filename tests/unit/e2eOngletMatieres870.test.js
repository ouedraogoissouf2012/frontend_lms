/**
 * #870 — les constats purs du parcours E2E « l'onglet Matières de la fiche de classe » (e2e/onglet-matieres.mjs), les
 * textes qu'il recopie du produit, et son pas dans le flux. Sans étape atteinte, rien n'est vert.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { AJOUTER, AJOUTER_UNE, CHANGER, RETIRER, VIDE, constater, constatsOnglet, filUnique, resumeOnglet } from '../../e2e/onglet-matieres.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')
const VERT = {
  vide: { texte: `Matières (0)\n${VIDE}`, titre: 'Matières (0)', bouton: true, filUnique: true },
  ajout: { statut: 201, offerte: false, titre: 'Matières (1)' },
  liste: { entetes: 'Matière | Enseignant | Actions', actions: true, debordePage: false },
  changement: { actuel: 'Enseignant actuel : Enseignant Un E2E', recap: true, ecritures: 0, lignesGardees: true },
  retrait: { effets: '… Aucune séance ni aucune note n’est effacée …', statut: 200, titre: 'Matières (0)' },
  refus: { statut: 409, alerte: 'Des leçons… : elle ne peut pas en être retirée.', ligneRestee: true },
}

describe('#870 — les textes recopiés sont ceux du produit', () => {
  it('l’onglet, la fenêtre d’ajout et les actions de la ligne', () => {
    expect(lire('src/components/classes/ProgrammeGestion.vue')).toContain(`const AJOUTER = '${AJOUTER}'`)
    expect(lire('src/components/classes/ProgrammeRattachement.vue')).toContain(`const BOUTON = '${AJOUTER_UNE}'`)
    const tableau = lire('src/components/classes/ClasseMatieresTab.vue')
    for (const texte of [VIDE, `>${CHANGER}<`, `>${RETIRER}<`]) expect(tableau).toContain(texte)
    expect(lire('src/components/classes/ProgrammeChangement.vue')).toContain('`Changer d’enseignant : ${props.ligne?.nom ?? \'\'}`')
    expect(lire('src/components/classes/ProgrammeRetrait.vue')).toContain('Aucune séance ni\n        aucune note n’est effacée')
  })
})

describe('#870 — les constats', () => {
  it('tout lu comme attendu : VERT', () => {
    const constats = constater(constatsOnglet(), VERT)
    expect(constats.filter((c) => !c.vert)).toEqual([])
    expect(resumeOnglet([{ taille: 'grand', echec: null, constats }]).vert).toBe(true)
  })

  it('avant #870 (pas de bouton) : ROUGE', () => {
    const constats = constater(constatsOnglet(), { vide: { ...VERT.vide, bouton: false, titre: '' } })
    expect(constats.filter((c) => !c.vert).length).toBeGreaterThan(15)
    expect(resumeOnglet([{ taille: 'grand', echec: 'aucun bouton', constats }]).vert).toBe(false)
  })

  it('« Annuler » qui écrit, ou une matière encore proposée après l’ajout : ROUGE', () => {
    const ecrit = constater(constatsOnglet(), { ...VERT, changement: { ...VERT.changement, ecritures: 1 } })
    expect(ecrit.find((c) => c.libelle.includes('n’écrit rien')).vert).toBe(false)
    const proposee = constater(constatsOnglet(), { ...VERT, ajout: { ...VERT.ajout, offerte: true } })
    expect(proposee.find((c) => c.libelle.includes('plus proposée')).vert).toBe(false)
  })

  it('le fil d’Ariane : celui de la barre quand elle l’affiche, aucun dans l’en-tête', () => {
    expect(filUnique({ barre: 'Accueil / Classe', entete: '6e A\n← Retour' })).toBe(true)
    expect(filUnique({ barre: 'Accueil / Classe', entete: 'Dashboard › Gestion de la Classe\n6e A' })).toBe(false)
    // Affichée mais vide : pas un fil.
    expect(filUnique({ barre: '', entete: '6e A' })).toBe(false)
    // Au téléphone, la barre n'affiche aucun fil : zéro fil n'est pas deux fils ; l'en-tête reste jugé.
    expect(filUnique({ barre: '', barreVisible: false, entete: '6e A' })).toBe(true)
    expect(filUnique({ barre: '', barreVisible: false, entete: 'Dashboard › Gestion de la Classe' })).toBe(false)
  })

  it('aucun résultat : jamais VERT', () => {
    expect(resumeOnglet([]).vert).toBe(false)
  })
})

describe('#870 — le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: L onglet Matieres de la fiche de classe (#870'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf(NOM))
    expect(flux.indexOf(NOM)).toBeGreaterThan(-1)
    expect(etape).toMatch(/^- name: L onglet Matieres de la fiche de classe \(#870[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/onglet-matieres.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/onglet-matieres-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-onglet-matieres.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/onglet-matieres-prepare.json" "$PWD/sortie"')
    expect(flux.indexOf(NOM)).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    expect(flux).toContain('cat sortie/onglet-matieres.md')
    expect(flux).toContain('sortie/onglet-matieres.json')
    expect(flux).toContain('sortie/onglet-matieres-prepare.json')
  })
})

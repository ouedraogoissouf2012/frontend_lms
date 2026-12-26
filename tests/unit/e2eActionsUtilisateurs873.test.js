/**
 * #873 — les constats purs du parcours « les actions du tableau Utilisateurs » (e2e/actions-utilisateurs.mjs).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { constater } from '../../e2e/page-utilisateurs.mjs'
import { boiteDansLaFenetre, boiteDansLeCadre, constatsActions, resumeActions } from '../../e2e/actions-utilisateurs.mjs'

const BON_GRAND = {
  table: { menuLateralOuvert: true, debordePage: false, debordeTableau: false, actionsVisibles: true, nomEtAdresseEntiers: true },
  clavier: { boutonNommeLeCompte: true, ouvreEtFocus: true, echapFerme: true, focusRevenu: true },
}
const BON_TELEPHONE = {
  table: { debordePage: false },
  clavier: { boutonNommeLeCompte: true },
  menu: { dansLEcran: true, derniereDansLEcran: true, ficheDuBonCompte: true },
}

describe('#873 — les constats du parcours', () => {
  it('tout mesuré comme attendu : VERT aux deux tailles', () => {
    const resultats = [
      { taille: 'grand', echec: null, constats: constater(constatsActions('grand'), BON_GRAND) },
      { taille: 'telephone', echec: null, constats: constater(constatsActions('telephone'), BON_TELEPHONE) },
    ]
    expect(resumeActions(resultats).vert).toBe(true)
  })

  it('avant #873 (aucun menu de ligne, actions coupées) : ROUGE, chaque écart nommé', () => {
    const avant = { table: { ...BON_GRAND.table, debordeTableau: true, actionsVisibles: false }, clavier: {} }
    const constats = constater(constatsActions('grand'), avant)
    const rouges = constats.filter((c) => !c.vert).map((c) => c.libelle)
    expect(rouges).toEqual([
      'le tableau tient dans son cadre',
      'les actions de la ligne au nom long sont visibles, sans défilement',
      'le bouton du menu de la ligne nomme le compte concerné',
      'Entrée ouvre le menu et y porte le focus',
      'Échap ferme le menu',
      'après Échap, le focus revient au bouton',
    ])
    expect(resumeActions([{ taille: 'grand', echec: null, constats }]).vert).toBe(false)
  })

  it('un échec du parcours, ou aucun résultat, est ROUGE', () => {
    expect(resumeActions([{ taille: 'grand', echec: 'connexion refusée', constats: [] }]).vert).toBe(false)
    expect(resumeActions([]).vert).toBe(false)
  })
})

describe('#873 — le pas du flux E2E', () => {
  const flux = readFileSync(resolve(process.cwd(), '.github/workflows/e2e.yml'), 'utf8')
  const NOM = '- name: Les actions du tableau Utilisateurs (#873'

  it('joué même si un parcours précédent a rougi, avant le relevé #894 ; résumé et sorties gardés', () => {
    const debut = flux.indexOf(NOM)
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(flux.indexOf('- name: Connexions par minute contre le limiteur (#894)'))
    const etape = flux.slice(debut, flux.indexOf('\n      - name: ', debut))
    expect(etape).toMatch(/^- name: Les actions du tableau Utilisateurs \(#873[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/actions-utilisateurs.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/actions-utilisateurs-prepare.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-actions-utilisateurs.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/actions-utilisateurs-prepare.json" "$PWD/sortie"')
    expect(flux).toContain('cat sortie/actions-utilisateurs.md')
    expect(flux).toContain('sortie/actions-utilisateurs.json')
  })
})

describe('#873 — les boîtes', () => {
  const FENETRE = { width: 390, height: 844 }

  it('dans la fenêtre : entière, ni absente ni vide', () => {
    expect(boiteDansLaFenetre({ x: 182, y: 500, width: 200, height: 96 }, FENETRE)).toBe(true)
    expect(boiteDansLaFenetre({ x: 250, y: 500, width: 200, height: 96 }, FENETRE)).toBe(false)
    expect(boiteDansLaFenetre({ x: 182, y: 800, width: 200, height: 96 }, FENETRE)).toBe(false)
    expect(boiteDansLaFenetre(null, FENETRE)).toBe(false)
    expect(boiteDansLaFenetre({ x: 0, y: 0, width: 0, height: 0 }, FENETRE)).toBe(false)
  })

  it('dans le cadre : la cellule des actions ne dépasse pas le bord droit du tableau', () => {
    const cadre = { x: 292, y: 200, width: 956, height: 600 }
    expect(boiteDansLeCadre({ x: 1150, y: 300, width: 90, height: 60 }, cadre)).toBe(true)
    expect(boiteDansLeCadre({ x: 1200, y: 300, width: 110, height: 60 }, cadre)).toBe(false)
    expect(boiteDansLeCadre(null, cadre)).toBe(false)
  })
})

/**
 * #921-a — les constats purs du parcours « Classes montre toutes les périodes par défaut »
 * (e2e/classes-toutes-periodes.mjs), sa préparation et son pas dans le flux E2E.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { constater } from '../../e2e/page-utilisateurs.mjs'
import {
  ETAPES_921, TAILLES_921, TOUTES_LES_PERIODES, constatsToutesPeriodes, resumeToutesPeriodes,
} from '../../e2e/classes-toutes-periodes.mjs'

const lire = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')

const BON = {
  filtre: { enCoursProposee: true, parDefaut: TOUTES_LES_PERIODES },
  liste: { sansPeriode: true, dePeriode: true },
  choix: { dePeriodeGardee: true, sansPeriodeMasquee: true },
  retour: { sansPeriodeRendue: true },
}

describe('#921-a — les constats du parcours', () => {
  it('1920 et 390, les deux tailles de la recette', () => {
    expect(TAILLES_921.map((t) => [t.nom, t.width])).toEqual([['grand', 1920], ['telephone', 390]])
  })

  it('tout lu comme attendu : VERT', () => {
    const constats = constater(constatsToutesPeriodes(), BON)
    expect(constats.every((c) => c.vert)).toBe(true)
    expect(constats).toHaveLength(7)
  })

  it('le défaut d’avant (la période en cours, la classe sans période cachée) : ROUGE sur ces deux constats seulement', () => {
    const avant = { ...BON, filtre: { ...BON.filtre, parDefaut: 'ANNEE E2E (en cours)' }, liste: { ...BON.liste, sansPeriode: false } }
    const rouges = constater(constatsToutesPeriodes(), avant).filter((c) => !c.vert)
    expect(rouges.map((c) => c.libelle)).toEqual([
      `au chargement, le filtre dit « ${TOUTES_LES_PERIODES} »`, 'la classe sans période paraît sans manipulation',
    ])
    expect(rouges[0].lu).toBe('ANNEE E2E (en cours)')
  })

  it('le choix d’une période devenu impossible : ROUGE', () => {
    const constats = constater(constatsToutesPeriodes(), { ...BON, choix: { dePeriodeGardee: true, sansPeriodeMasquee: false } })
    expect(constats.filter((c) => !c.vert).map((c) => c.libelle)).toEqual(['la période en cours choisie, la classe sans période s’efface'])
  })

  it('aucune période en cours proposée (le jeu n’a rien monté) : ROUGE, le constat ne passe pas à vide', () => {
    const constats = constater(constatsToutesPeriodes(), { ...BON, filtre: { ...BON.filtre, enCoursProposee: false } })
    expect(constats.some((c) => !c.vert)).toBe(true)
  })

  it('rien lu : chaque constat est ROUGE', () => {
    expect(constater(constatsToutesPeriodes(), {}).every((c) => !c.vert)).toBe(true)
  })
})

describe('#921-a — le résumé', () => {
  it('un échec du parcours est ROUGE avec sa raison ; les captures sont nommées', () => {
    const { markdown, vert } = resumeToutesPeriodes([{ taille: 'grand', echec: 'connexion refusée : x', constats: [] }])
    expect(vert).toBe(false)
    expect(markdown).toContain('- ROUGE : connexion refusée : x')
    expect(markdown).toContain(`{${ETAPES_921.join(',')}}_{grand,telephone}_{clair,sombre}.png`)
  })

  it('aucun résultat : jamais VERT', () => {
    expect(resumeToutesPeriodes([]).vert).toBe(false)
  })
})

describe('#921-a — la préparation et le pas du flux E2E', () => {
  const flux = lire('.github/workflows/e2e.yml')
  const NOM = '- name: Classes, toutes les periodes par defaut (#921-a'

  it('joué même si un parcours précédent a rougi, juste avant le relevé #894, la marque « en cours » toujours retirée', () => {
    const debut = flux.indexOf(NOM)
    const releve = flux.indexOf('- name: Connexions par minute contre le limiteur (#894)')
    expect(debut).toBeGreaterThan(-1)
    expect(debut).toBeLessThan(releve)
    const etape = flux.slice(debut, flux.indexOf('- name: ', debut + NOM.length))
    expect(etape).toMatch(/^- name: Classes, toutes les periodes par defaut \(#921-a[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-classes-toutes-periodes.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/classes-toutes-periodes-prepare.json" "$PWD/sortie" || rc=$?')
    expect(etape.indexOf('|| rc=$?')).toBeLessThan(etape.indexOf('classes-toutes-periodes-prepare.json" defaire'))
    expect(etape.indexOf('exit "$rc"')).toBeGreaterThan(etape.indexOf('classes-toutes-periodes-prepare.json" defaire'))
    expect(flux).toContain('cat sortie/classes-toutes-periodes.md')
    expect(flux).toContain('sortie/classes-toutes-periodes.json')
  })

  it('la préparation monte une classe SANS période et une classe de la période en cours, refuse la production', () => {
    const php = lire('e2e/classes-toutes-periodes.php')
    expect(php).toContain("'training_session_id' => null")
    expect(php).toContain("'training_session_id' => $periode->id")
    expect(php).toContain("app()->environment('production')")
  })

  it('le parcours ne simule aucune réponse : tout vient du vrai serveur', () => {
    expect(lire('e2e/parcours-classes-toutes-periodes.mjs')).not.toMatch(/page\.route\(/)
  })
})

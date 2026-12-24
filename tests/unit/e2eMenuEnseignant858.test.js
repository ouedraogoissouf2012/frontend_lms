// @vitest-environment node
/**
 * #858 : les constats purs du parcours E2E « Mes séances » au menu de l'enseignant (e2e/menu-enseignant.mjs).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { constater, indexDeLEntree, nomDeCapture, resumer } from '../../e2e/menu-enseignant.mjs'

const APRES = {
  menu: [
    { libelle: 'Dashboard', href: '/teacher/dashboard' },
    { libelle: 'Mes séances', href: '/teacher/seances' },
    { libelle: 'Emploi du Temps', href: '/teacher/schedule' },
  ],
  arrivee: '/teacher/seances',
  titre: 'Mes Séances',
}
const rouges = (lu) => constater(lu).filter((c) => !c.vert).map((c) => c.libelle)

describe('#858 — constats du parcours', () => {
  it('le menu attendu est vert', () => {
    expect(rouges(APRES)).toEqual([])
  })

  it('le menu d’avant (aucune entrée « Mes séances ») est rouge sur chaque constat', () => {
    const avant = { menu: APRES.menu.filter((e) => e.href !== '/teacher/seances'), arrivee: null, titre: null }
    expect(rouges(avant)).toEqual([
      '« Mes séances » est la 2e entrée du menu',
      'la 2e entrée mène à /teacher/seances',
      'une seule entrée « Mes séances »',
      'le clic mène à /teacher/seances',
      "la page « Mes Séances » s'affiche",
    ])
  })

  it('le tiroir d’avant (« Mes Séances Visio ») n’est pas pris pour l’entrée attendue', () => {
    const tiroir = { menu: [{ libelle: 'Calendrier de l’année', href: '/calendrier' }, { libelle: 'Mes Séances Visio', href: '/teacher/seances' }], arrivee: null, titre: null }
    expect(indexDeLEntree(tiroir.menu)).toBe(-1)
    expect(rouges(tiroir)).toContain('« Mes séances » est la 2e entrée du menu')
    expect(rouges(tiroir)).not.toContain('la 2e entrée mène à /teacher/seances')
  })

  it('une entrée en double, mal placée ou vers une autre cible est rouge', () => {
    const double = { ...APRES, menu: [...APRES.menu, { libelle: 'Mes séances', href: '/teacher/seances' }] }
    expect(rouges(double)).toEqual(['une seule entrée « Mes séances »'])
    const malPlacee = { ...APRES, menu: [APRES.menu[0], APRES.menu[2], APRES.menu[1]] }
    expect(rouges(malPlacee)).toEqual(['« Mes séances » est la 2e entrée du menu', 'la 2e entrée mène à /teacher/seances'])
    const autreCible = { ...APRES, menu: [APRES.menu[0], { libelle: 'Mes séances', href: '/teacher/schedule' }], arrivee: '/teacher/schedule' }
    expect(rouges(autreCible)).toEqual(['la 2e entrée mène à /teacher/seances', 'le clic mène à /teacher/seances'])
  })

  it('le nom des captures est stable', () => {
    expect(nomDeCapture('menu', 'telephone', 'clair')).toBe('menu_telephone_clair.png')
  })
})

describe('#858 — résumé', () => {
  it('vert seulement si chaque taille est verte, et rouge sur un échec du parcours', () => {
    const vert = { taille: 'grand', echec: null, constats: constater(APRES), menu: APRES.menu }
    expect(resumer([vert]).vert).toBe(true)
    expect(resumer([vert, { taille: 'telephone', echec: 'connexion refusée : x' }]).vert).toBe(false)
    expect(resumer([]).vert).toBe(false)
    expect(resumer([vert]).markdown).toContain('menu lu : Dashboard (/teacher/dashboard) ; Mes séances (/teacher/seances)')
  })
})

describe('#858 — le parcours est joué par la CI', () => {
  const flux = readFileSync(resolve(process.cwd(), '.github/workflows/e2e.yml'), 'utf8')

  it('l’étape tourne même si un parcours précédent a rougi, avec le jeu et la sortie', () => {
    const etape = flux.slice(flux.indexOf('- name: « Mes séances » au menu de l enseignant (#858'))
    expect(etape).toMatch(/^- name: « Mes séances » au menu de l enseignant \(#858[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('outils/parcours-menu-enseignant.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie"')
  })

  it('le résumé et l’artefact portent les sorties du parcours', () => {
    expect(flux).toContain('cat sortie/menu-enseignant.md')
    expect(flux).toContain('sortie/menu-enseignant.json')
    expect(flux).toMatch(/^\s+sortie\/menu-enseignant\.md$/m)
  })
})

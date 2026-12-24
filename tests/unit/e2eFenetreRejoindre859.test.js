/**
 * #859 — les constats purs du parcours E2E « fenêtre Rejoindre le cours » (e2e/fenetre-rejoindre.mjs), et son pas dans
 * le flux. Un constat n'est vert que sur ce qui a été LU : une fenêtre non lue, une phrase manquante ou une phrase
 * interdite (bloc de l'autre rôle, phrase sans fondement, faute) le rend rouge.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  APPRENANT_ATTENDU, ENSEIGNANT_ATTENDU, JAMAIS, MODES_ATTENDUS, constater, lireLeTexte, resumeFenetreRejoindre,
} from '../../e2e/fenetre-rejoindre.mjs'

const MODES = MODES_ATTENDUS.join('\n')
const ENSEIGNANT = `${MODES}\nEnregistrement de la séance\n${ENSEIGNANT_ATTENDU.join('\n')}`
const APPRENANT = `${MODES}\nEnregistrement de la séance\n${APPRENANT_ATTENDU.join('\n')}`

describe('lireLeTexte', () => {
  it('vert quand tout est là et rien d’interdit', () => {
    expect(lireLeTexte('a b c', ['a', 'c'], ['z']).vert).toBe(true)
  })
  it('rouge sur une phrase manquante, et la nomme', () => {
    expect(lireLeTexte('a b', ['a', 'c'], [])).toEqual({ vert: false, manque: ['c'], present: [] })
  })
  it('rouge sur une phrase interdite, et la nomme', () => {
    expect(lireLeTexte('a z', ['a'], ['z'])).toEqual({ vert: false, manque: [], present: ['z'] })
  })
  it('une fenêtre non lue n’est jamais verte', () => {
    expect(lireLeTexte('', [], []).vert).toBe(false)
    expect(lireLeTexte(null, [], []).vert).toBe(false)
  })
  it('lit l’espace insécable et les retours à la ligne comme des espaces', () => {
    expect(lireLeTexte('environ 12 %\n d\'une', ['12 % d\'une'], []).vert).toBe(true)
  })
})

describe('constater — chaque rôle lit SON bloc', () => {
  it('les deux fenêtres conformes : quatre constats verts', () => {
    const c = constater({ enseignant: ENSEIGNANT, apprenant: APPRENANT })
    expect(c).toHaveLength(4)
    expect(c.every((x) => x.vert)).toBe(true)
  })

  it('le bloc de l’apprenant montré à l’enseignant : rouge (la falsification comportementale)', () => {
    const c = constater({ enseignant: APPRENANT, apprenant: APPRENANT })
    const bloc = c.find((x) => x.libelle.startsWith('enseignant : son bloc'))
    expect(bloc.vert).toBe(false)
    expect(bloc.present).toContain("Seul l'enseignant de la séance")
  })

  it('le bloc de l’enseignant montré à l’apprenant : rouge', () => {
    const c = constater({ enseignant: ENSEIGNANT, apprenant: ENSEIGNANT })
    expect(c.find((x) => x.libelle.startsWith('apprenant : son bloc')).vert).toBe(false)
  })

  it('les textes d’avant #859 : rouges (sans accents, phrases sans fondement)', () => {
    const avant = 'Video complete\nVotre camera est active\nenviron 300 Mo par heure — 15% d une enveloppe de 2 Go\n'
      + 'Enregistrement de la séance\nLes vignettes et les micros des apprenants ne sont pas captés.\n'
      + "Refuser est un choix normal : vous suivez le cours, vous n'êtes simplement pas capté.\n"
      + "Être inclus dans l'enregistrement de cette séance."
    const c = constater({ enseignant: avant, apprenant: avant })
    expect(c.every((x) => !x.vert)).toBe(true)
    expect(c[0].present).toEqual(expect.arrayContaining(['Video complete', 'camera', 'd une', 'micros', 'vignettes']))
  })

  it('aucune phrase interdite ne se cache dans une phrase attendue', () => {
    for (const p of [...MODES_ATTENDUS, ...ENSEIGNANT_ATTENDU, ...APPRENANT_ATTENDU]) {
      for (const j of JAMAIS) expect(p.includes(j), `${p} contient ${j}`).toBe(false)
    }
  })
})

describe('resumeFenetreRejoindre', () => {
  it('vert seulement si chaque taille est lue et verte', () => {
    const ok = { taille: 'grand', echec: null, constats: constater({ enseignant: ENSEIGNANT, apprenant: APPRENANT }) }
    expect(resumeFenetreRejoindre([ok]).vert).toBe(true)
    expect(resumeFenetreRejoindre([]).vert).toBe(false)
    expect(resumeFenetreRejoindre([{ ...ok, echec: 'connexion refusée' }]).vert).toBe(false)
    expect(resumeFenetreRejoindre([{ ...ok, constats: [] }]).vert).toBe(false)
  })
  it('dit ce qui manque et ce qui est présent à tort', () => {
    const r = { taille: 'telephone', echec: null, constats: constater({ enseignant: APPRENANT, apprenant: APPRENANT }) }
    const { markdown } = resumeFenetreRejoindre([r])
    expect(markdown).toContain('ROUGE : enseignant : son bloc')
    expect(markdown).toContain('présent à tort')
  })
})

describe('#859 — le pas du flux E2E', () => {
  const flux = readFileSync(resolve(process.cwd(), '.github/workflows/e2e.yml'), 'utf8')

  it('joué même si un parcours précédent a rougi, avec l’outil de la mesure ; résumé et sorties gardés', () => {
    const etape = flux.slice(flux.indexOf('- name: Fenetre Rejoindre le cours, textes et consentement (#859'))
    expect(etape).toMatch(/^- name: Fenetre Rejoindre le cours, textes et consentement \(#859[^\n]*\n\s+if: \$\{\{ !cancelled\(\) \}\}/)
    expect(etape).toContain('en_e2e php "$PWD/mesure/e2e/fenetre-rejoindre.php" "$PWD/back" "$PWD/sortie/jeu.json" "$PWD/sortie/fenetre-rejoindre-seances.json"')
    expect(etape).toContain('en_e2e node "$PWD/outils/parcours-fenetre-rejoindre.mjs" "$PWD/sortie/jeu.json" "$PWD/sortie/fenetre-rejoindre-seances.json" "$PWD/sortie"')
    expect(flux).toContain('cat sortie/fenetre-rejoindre.md')
    expect(flux).toContain('sortie/fenetre-rejoindre.json')
    expect(flux).toContain('sortie/fenetre-rejoindre-seances.json')
  })
})

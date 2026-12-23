// @vitest-environment node
/**
 * #855 (remarque n° 5 du test 2) : « N/A » ne s'affiche plus nulle part. La garde `lint:na` lit tout src/ ; cliquet à 0.
 *
 * Le dernier cas lit le VRAI arbre : il rougit tant qu'un seul sigle reste sous src/ (73 relevés avant le correctif).
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { estLu, occurrences, rapport } from '../../scripts/lib/sansNA.mjs'

const RACINE = resolve(__dirname, '../..')

describe('#855 — la garde attrape le sigle', () => {
  it('dans un repli de gabarit, avec sa ligne et sa colonne', () => {
    const o = occurrences('src/a.vue', "<p>\n  {{ x || 'N/A' }}\n</p>")
    expect(o).toEqual([{ fichier: 'src/a.vue', ligne: 2, colonne: 12, extrait: "{{ x || 'N/A' }}" }])
  })

  it('dans un gabarit littéral, un attribut ou un commentaire', () => {
    expect(occurrences('src/b.js', 'const t = `Classe: ${c || "N/A"}`')).toHaveLength(1)
    expect(occurrences('src/c.vue', '<span title="N/A">N/A</span>')).toHaveLength(2)
    expect(occurrences('src/d.js', "// repli 'N/A' identique")).toHaveLength(1)
  })

  it('ne confond pas le sigle avec un mot qui le contient, ni avec la lecture minuscule d’une donnée', () => {
    expect(occurrences('src/e.js', "const a = 'UN/AB' + 'N/AB'")).toEqual([])
    expect(occurrences('src/f.js', "return n && n !== 'n/a' ? n : null")).toEqual([])
  })

  it('ne lit que les sources', () => {
    expect(estLu('src/a.vue')).toBe(true)
    expect(estLu('src/a.js')).toBe(true)
    expect(estLu('src/assets/logo.png')).toBe(false)
    expect(occurrences('src/notes.md', 'N/A')).toEqual([])
  })

  it('rapport : vert à 0, rouge sur une occurrence, rouge si rien n’est lu', () => {
    expect(rapport([], 12).vert).toBe(true)
    const rouge = rapport([{ fichier: 'src/a.vue', ligne: 2, colonne: 12, extrait: "'N/A'" }], 12)
    expect(rouge.vert).toBe(false)
    expect(rouge.lignes.join('\n')).toContain('src/a.vue:2:12')
    expect(rapport([], 0).vert).toBe(false)
  })
})

describe('#855 — l’arbre réel', () => {
  const lire = (dossier) => readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name)
    if (e.isDirectory()) return lire(chemin)
    const posix = relative(RACINE, chemin).split(sep).join('/')
    return e.isFile() && estLu(posix) ? [posix] : []
  })

  it('aucun « N/A » sous src/ (cliquet à 0)', () => {
    const fichiers = lire(join(RACINE, 'src'))
    expect(fichiers.length).toBeGreaterThan(100)
    const toutes = fichiers.flatMap((f) => occurrences(f, readFileSync(join(RACINE, f), 'utf8')))
    expect(toutes.map((o) => `${o.fichier}:${o.ligne}`)).toEqual([])
  })
})

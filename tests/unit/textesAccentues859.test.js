// @vitest-environment node
/**
 * #859 — la garde `lint:accents` : les textes VISIBLES des trois fichiers de la fenêtre « Rejoindre le cours » en
 * français correct (accents, élisions). Le dernier cas lit le VRAI arbre : il rougit tant qu'une faute reste
 * (15 relevées avant le correctif, toutes dans VisioJoinChoice.vue).
 */
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { FICHIERS, fautes, litteraux, rapport, textesVisibles } from '../../scripts/lib/textesAccentues.mjs'

const RACINE = resolve(__dirname, '../..')
const mots = (fichier, contenu) => fautes(fichier, contenu).map((f) => f.extrait.split(' — ')[0])

describe('#859 — la garde attrape les fautes des textes visibles', () => {
  it('un mot sans accent dans un littéral, avec sa ligne et sa colonne', () => {
    const f = fautes('src/a.js', "const a = 1\nconst nom = 'Video complete'")
    expect(f.map(({ ligne, colonne }) => [ligne, colonne])).toEqual([[2, 14], [2, 20]])
    expect(f[0].faute).toBe('mot sans accent')
  })

  it('une élision perdue, dans un gabarit littéral et dans le texte d’un gabarit Vue', () => {
    expect(mots('src/b.js', 'const t = `${n}% d une enveloppe`')).toEqual(['d'])
    expect(mots('src/c.vue', '<template>\n  <p>Partager l ecran</p>\n</template>')).toEqual(['l', 'ecran'])
  })

  it('les attributs lus à l’écran et les chaînes des moustaches', () => {
    expect(mots('src/d.vue', '<template><button aria-label="Couper la camera">{{ ok ? \'Video\' : x }}</button></template>'))
      .toEqual(['camera', 'Video'])
  })

  it('ne lit ni les commentaires, ni le style, ni les identifiants', () => {
    const vue = '<template>\n  <!-- la video d une seance -->\n  <p>Vidéo</p>\n</template>\n'
      + '<script setup>\n// Honnetete : la video d une seance\n/* camera */\nconst video = 1\n</script>\n'
      + '<style scoped>\n.video { color: red }\n</style>'
    expect(fautes('src/e.vue', vue)).toEqual([])
  })

  it('n’attrape pas les mots français justes, ni leurs formes accentuées', () => {
    const juste = "'Vidéo complète, caméra, d\\'une enveloppe, l\\'écran, le plus sûr, sur le côté, il a ou non, 12 %'"
    expect(fautes('src/f.js', `const t = ${juste}`)).toEqual([])
    expect(fautes('src/g.js', "const k = 'reutilisation'")).toEqual([])
  })

  it('ne lit que les fichiers de code', () => {
    expect(textesVisibles('src/notes.md', 'video')).toEqual([])
  })

  it('litteraux : relit le code des expressions d’un gabarit', () => {
    expect(litteraux('`a ${f(\'b\')} c`').map((l) => l.texte)).toEqual(['a ', 'b', ' c'])
  })

  it('litteraux : décode l’échappement \\u00a0, qui ne masque donc pas une faute', () => {
    expect(litteraux(String.raw`'a b' + 'd\'une'`).map((l) => l.texte)).toEqual(['a b', "d'une"])
    expect(mots('src/x.js', String.raw`const t = 'la video : d une'`)).toEqual(['video', 'd'])
  })

  it('rapport : vert à 0, rouge sur une faute, rouge si rien n’est lu, rouge si un fichier manque', () => {
    expect(rapport([], { lus: 3, textes: 40, absents: [] }).vert).toBe(true)
    const une = [{ fichier: 'src/a.js', ligne: 2, colonne: 14, faute: 'mot sans accent', extrait: 'Video' }]
    const rouge = rapport(une, { lus: 3, textes: 40, absents: [] })
    expect(rouge.vert).toBe(false)
    expect(rouge.lignes.join('\n')).toContain('src/a.js:2:14  mot sans accent : Video')
    expect(rapport([], { lus: 0, textes: 0, absents: [] }).vert).toBe(false)
    expect(rapport([], { lus: 3, textes: 0, absents: [] }).vert).toBe(false)
    expect(rapport([], { lus: 2, textes: 40, absents: ['src/x.vue'] }).vert).toBe(false)
  })
})

describe('#859 — le vrai arbre', () => {
  it('les fichiers de la fenêtre, et ceux du modérateur en salle (#897), existent', () => {
    for (const f of FICHIERS) expect(existsSync(join(RACINE, f)), f).toBe(true)
  })

  it('aucune faute dans les textes visibles de la fenêtre et de la salle', () => {
    const toutes = FICHIERS.flatMap((f) => fautes(f, readFileSync(join(RACINE, f), 'utf8')))
    expect(toutes.map((o) => `${o.fichier}:${o.ligne} ${o.extrait}`)).toEqual([])
  })

  it('le script est branché dans package.json et dans le flux de lint', () => {
    const paquet = JSON.parse(readFileSync(join(RACINE, 'package.json'), 'utf8'))
    expect(paquet.scripts['lint:accents']).toBe('node scripts/lint-textes-accentues.mjs')
    expect(readFileSync(join(RACINE, '.github/workflows/lint.yml'), 'utf8')).toContain('run: npm run lint:accents')
  })
})

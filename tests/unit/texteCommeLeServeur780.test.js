/**
 * #780 — un texte compté COMME LE SERVEUR le comptera.
 *
 * Laravel élague toute chaîne reçue (middleware TrimStrings → `Str::trim` : `\s` Unicode et une liste de caractères
 * invisibles, vendor/laravel/framework/src/Illuminate/Support/Str.php:32 et :1613), puis `min`/`max` comptent des
 * caractères (`mb_strlen`, Validation/Concerns/ValidatesAttributes.php:2780). Une règle tenue à l'écran doit l'être
 * aussi au serveur, et l'inverse : sinon le bouton s'active pour un motif que le serveur refusera (422).
 *
 * Les longueurs attendues ci-dessous ne sont PAS déduites : elles ont été MESURÉES le 13/12/2026 sur le Laravel 12 du
 * serveur (PHP 8.3.14), par `mb_strlen(Str::trim($texte))` sur chacun de ces textes.
 */
import { describe, it, expect } from 'vitest'
import { elaguerCommeLeServeur, longueurCommeLeServeur } from '@/utils/texteCommeLeServeur'

const MESURES_DU_SERVEUR = [
  ['des espaces ASCII aux deux bouts', '  Dossier incomplet  ', 17],
  ['des espaces sans chasse U+200B (que trim() de JS garde)', 'Court​​​​​', 5],
  ['des espaces insécables U+00A0', ' Court ', 5],
  ['des espaces idéographiques U+3000', '　Court　', 5],
  ['un U+0085 (NEL, que \\s de JS ignore)', '\u0085Court\u0085', 5],
  ['un U+FEFF (BOM)', '﻿Court﻿', 5],
  ['des séparateurs de ligne et de paragraphe', ' Court ', 5],
  ['un espace oghamique U+1680', ' Court ', 5],
  ['une étiquette invisible U+E0020 (hors du plan de base)', 'Court\u{E0020}', 5],
  ['un blanc braille U+2800', '⠀Court', 5],
  ['un emoji, qui compte UN caractère', 'Très bien 👍', 11],
  ['des lettres accentuées', 'Éèêà ôûç', 8],
  ['un invisible À L’INTÉRIEUR, gardé', 'Co​urt', 6],
]

describe('#780 — longueurCommeLeServeur', () => {
  it.each(MESURES_DU_SERVEUR)('%s : la longueur mesurée au serveur', (_cas, texte, attendue) => {
    expect(longueurCommeLeServeur(texte)).toBe(attendue)
  })

  it('le compte naïf de JS se tromperait : c’est la raison de ce module', () => {
    expect('Court​​​​​'.trim().length).toBe(10)
    expect('Très bien 👍'.trim().length).toBe(12)
  })

  it('une valeur absente ou qui n’est pas un texte compte zéro', () => {
    expect(longueurCommeLeServeur(undefined)).toBe(0)
    expect(longueurCommeLeServeur(null)).toBe(0)
    expect(longueurCommeLeServeur(42)).toBe(0)
    expect(longueurCommeLeServeur('   ​　 ')).toBe(0)
  })
})

describe('#780 — elaguerCommeLeServeur', () => {
  it('retire les blancs et les invisibles des deux bouts, jamais ceux de l’intérieur', () => {
    expect(elaguerCommeLeServeur('　 Co​urt ​')).toBe('Co​urt')
  })

  it('garde un emoji entier (aucune demi-paire de substitution)', () => {
    expect(elaguerCommeLeServeur(' 👍 ')).toBe('👍')
  })
})

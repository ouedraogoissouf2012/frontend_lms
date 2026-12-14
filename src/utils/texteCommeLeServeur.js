/**
 * #780 (règle R4) — un texte compté COMME LE SERVEUR le comptera.
 *
 * Laravel élague toute chaîne reçue (middleware TrimStrings → `Str::trim`, vendor/laravel/framework/src/Illuminate/
 * Support/Str.php:1613 : `\s` en mode Unicode et la liste INVISIBLE_CHARACTERS de Str.php:32), puis les règles `min` et
 * `max` comptent des CARACTÈRES (`mb_strlen`, Validation/Concerns/ValidatesAttributes.php:2780).
 *
 * `String.prototype.trim` n'en retire qu'une partie (ni U+200B, ni U+0085, ni U+2800…) et `.length` compte des unités
 * UTF-16 (un emoji vaut 2) : une règle tenue à l'écran serait refusée au serveur (422), ou l'inverse. Les cas limites
 * sont mesurés sur le vrai serveur dans tests/unit/texteCommeLeServeur780.test.js.
 */

/** Str::INVISIBLE_CHARACTERS (Laravel 12), point de code par point de code. */
const INVISIBLES = new Set([
  0x0009, 0x0020, 0x00a0, 0x00ad, 0x034f, 0x061c, 0x115f, 0x1160, 0x17b4, 0x17b5, 0x180e,
  0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a,
  0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x202f, 0x205f,
  0x2060, 0x2061, 0x2062, 0x2063, 0x2064, 0x2065, 0x206a, 0x206b, 0x206c, 0x206d, 0x206e, 0x206f,
  0x3000, 0x2800, 0x3164, 0xfeff, 0xffa0,
  0x1d159, 0x1d173, 0x1d174, 0x1d175, 0x1d176, 0x1d177, 0x1d178, 0x1d179, 0x1d17a, 0xe0020,
])

/** `\s` du PCRE en mode Unicode (le `u` de PHP) : les espaces Unicode de JS, plus U+0085 que JS n'y range pas. */
const ESPACE = /\s/u
const NEL = 0x0085

const estElague = (caractere) => {
  const code = caractere.codePointAt(0)
  return code === NEL || INVISIBLES.has(code) || ESPACE.test(caractere)
}

/** Les caractères (points de code) du texte élagué comme au serveur ; un non-texte n'en a aucun. */
function caracteresElagues(texte) {
  const caracteres = typeof texte === 'string' ? Array.from(texte) : []
  let debut = 0
  let fin = caracteres.length
  while (debut < fin && estElague(caracteres[debut])) debut++
  while (fin > debut && estElague(caracteres[fin - 1])) fin--

  return caracteres.slice(debut, fin)
}

/** @param {unknown} texte @returns {string} le texte tel que le serveur le recevra, après TrimStrings */
export const elaguerCommeLeServeur = (texte) => caracteresElagues(texte).join('')

/** @param {unknown} texte @returns {number} sa longueur pour les règles `min`/`max` du serveur */
export const longueurCommeLeServeur = (texte) => (typeof texte === 'string' ? texte.trim().length : 0)

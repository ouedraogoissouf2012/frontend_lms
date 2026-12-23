/**
 * Aucun « N/A » sous src/ (#855, remarque n° 5 du test 2) : logique pure, sans entrée-sortie, testée.
 *
 * « N/A » est un sigle anglais : il ne dit rien à un apprenant, ni ce qui manque, ni pourquoi. Chaque valeur absente
 * se dit en français, champ par champ, depuis `src/constants/valeursAbsentes.js`.
 *
 * Cliquet à 0, sans liste d'exceptions : la garde ne tolère AUCUNE occurrence, ni dans le code ni dans un commentaire
 * (un commentaire qui cite le sigle se reformule ; un repli copié depuis un commentaire est la voie de retour la plus
 * courte). La casse compte : le sigle affiché s'écrit « N/A ». La forme minuscule que `src/utils/seances.js` compare
 * reste permise : c'est la LECTURE d'une donnée reçue (une matière nommée ainsi n'est pas un nom), jamais un affichage.
 */

const EXTENSIONS = new Set(['.vue', '.js', '.ts', '.mjs', '.html'])

/** Le sigle, isolé : ni « N/AB » ni « UN/A » ne sont lui. */
export const MOTIF = /(?<![\p{L}\p{N}_])N\/A(?![\p{L}\p{N}_])/gu

function extension(fichier) {
  const i = fichier.lastIndexOf('.')
  return i === -1 ? '' : fichier.slice(i)
}

/** Un fichier source lu par la garde (chemin POSIX relatif à la racine du dépôt). */
export function estLu(fichier) {
  return EXTENSIONS.has(extension(fichier))
}

/**
 * Les occurrences du sigle dans un fichier.
 * @param {string} fichier chemin POSIX relatif à la racine du dépôt
 * @param {string} contenu
 * @returns {{ fichier: string, ligne: number, colonne: number, extrait: string }[]}
 */
export function occurrences(fichier, contenu) {
  if (!estLu(fichier)) return []
  const trouvees = []
  String(contenu).split(/\r\n|\r|\n/).forEach((texte, index) => {
    for (const m of texte.matchAll(MOTIF)) {
      trouvees.push({ fichier, ligne: index + 1, colonne: m.index + 1, extrait: texte.trim().slice(0, 140) })
    }
  })
  return trouvees
}

/**
 * Le rapport de la garde : vert à 0 occurrence, rouge sinon, chaque occurrence citée `fichier:ligne:colonne`.
 * @param {{ fichier: string, ligne: number, colonne: number, extrait: string }[]} toutes
 * @param {number} fichiersLus
 * @returns {{ vert: boolean, lignes: string[] }}
 */
export function rapport(toutes, fichiersLus) {
  if (fichiersLus === 0) return { vert: false, lignes: ['x Aucun fichier lu sous src/ : la garde ne prouve rien.'] }
  if (toutes.length === 0) return { vert: true, lignes: [`OK Aucun « N/A » dans ${fichiersLus} fichier(s) de src/.`] }
  return {
    vert: false,
    lignes: [
      `x ${toutes.length} « N/A » sous src/ (cliquet à 0, #855) :`,
      ...toutes.map((o) => `  ${o.fichier}:${o.ligne}:${o.colonne}  ${o.extrait}`),
      'Une valeur absente se dit en français et dit ce qui manque : importez le libellé de',
      "src/constants/valeursAbsentes.js (VALEUR_ABSENTE), ou ajoutez-y celui du champ. Un commentaire se reformule.",
    ],
  }
}

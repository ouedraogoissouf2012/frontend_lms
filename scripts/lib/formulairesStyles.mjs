/**
 * #778 — la lecture des STYLES pour la garde « un formulaire occupe toute la largeur de la page ».
 *
 * Une feuille (bloc <style> d'un composant, fichier .css ou .scss) devient une liste de règles À PLAT : les sélecteurs
 * imbriqués du SCSS sont composés (`&` remplacé, sinon descendance), et seules les déclarations qui peuvent BRIDER une
 * largeur sont gardées. Les `@use` / `@import` d'un fichier du dépôt sont suivis : leurs règles sont compilées dans le
 * bloc qui les importe, elles s'appliquent donc à ses éléments.
 *
 * Fail-closed : un import introuvable ou une feuille illisible est REFUSÉ (exception), jamais ignoré — une garde qui se
 * tait sur ce qu'elle ne lit pas ne prouve rien.
 */
import postcssScss from 'postcss-scss'
import { posix } from 'node:path'

/** Les propriétés lues : une borne maximale, ou une largeur imposée. */
const BORNES = new Set(['max-width', 'max-inline-size'])
const LARGEURS = new Set(['width', 'inline-size', 'flex-basis'])

/** Les valeurs qui ne bornent rien. */
const NE_BORNE_PAS = /^(?:none|100%|initial|inherit|unset|revert|revert-layer|auto)$/i

/** Une largeur ABSOLUE : une seule longueur, hors des 0/1px du masquage accessible. */
const LONGUEUR_ABSOLUE = /^\d*\.?\d+(?:px|rem|em|ch|ex|vw|cm|mm|in|pt|pc)$/i
const MASQUAGE = /^(?:0|1px)$/i

/** Les blocs que le compilateur n'applique pas tels quels à un élément. */
const AT_RULES_IGNOREES = new Set(['mixin', 'function', 'keyframes', '-webkit-keyframes', 'font-face', 'each', 'for', 'while'])

const valeurNue = (valeur) => valeur.replace(/\s*!important\s*$/i, '').trim()

/** Une borne maximale qui bride (tout sauf none, 100 %, auto et les mots-clés globaux). */
export const borneQuiBride = (valeur) => !NE_BORNE_PAS.test(valeurNue(valeur))

/** Une largeur imposée en longueur absolue (28rem, 400px) ; les 0/1px du masquage accessible n'en sont pas. */
export const largeurImposee = (valeur) => {
  const v = valeurNue(valeur)
  return LONGUEUR_ABSOLUE.test(v) && !MASQUAGE.test(v) && v.toLowerCase() !== '100vw'
}

/** Le genre d'une déclaration lue : 'borne', 'largeur', ou null quand elle ne touche pas la largeur. */
export function genreDeDeclaration(prop, valeur) {
  const p = prop.toLowerCase()
  if (BORNES.has(p)) return borneQuiBride(valeur) ? 'borne' : null
  if (LARGEURS.has(p)) return largeurImposee(valeur) ? 'largeur' : null
  return null
}

/** Compose un sélecteur enfant avec ceux de son parent (SCSS imbriqué). */
function composer(parents, enfants) {
  if (!parents.length) return enfants
  return parents.flatMap((p) => enfants.map((e) => (e.includes('&') ? e.replaceAll('&', p) : `${p} ${e}`)))
}

/** Les sélecteurs complets d'une règle, ou null si elle est dans un bloc non appliqué (mixin, keyframes…). */
function selecteursComplets(regle) {
  let selecteurs = regle.selectors
  for (let n = regle.parent; n && n.type !== 'root'; n = n.parent) {
    if (n.type === 'atrule' && AT_RULES_IGNOREES.has(n.name.toLowerCase())) return null
    if (n.type === 'rule') selecteurs = composer(n.selectors, selecteurs)
  }
  return selecteurs
}

/** Les chemins importés par une feuille SCSS (`@use`, `@forward`, `@import`), hors modules intégrés `sass:`. */
function importsScss(racine) {
  const chemins = []
  racine.walkAtRules(/^(?:use|forward|import)$/i, (at) => {
    for (const m of at.params.matchAll(/['"]([^'"]+)['"]/g)) if (!m[1].startsWith('sass:')) chemins.push(m[1])
  })
  return chemins
}

/** Les candidats d'un import Sass : partiel `_x.scss`, `x.scss`, `x.css`, index de dossier. */
function candidatsSass(depuis, cible) {
  const base = cible.startsWith('@/') ? posix.join('src', cible.slice(2)) : posix.join(posix.dirname(depuis), cible)
  if (/\.(?:s?css)$/.test(base)) return [base, posix.join(posix.dirname(base), `_${posix.basename(base)}`)]
  const dossier = posix.dirname(base)
  const nom = posix.basename(base)
  return [`${base}.scss`, posix.join(dossier, `_${nom}.scss`), `${base}.css`, posix.join(dossier, `_${nom}.css`),
    posix.join(base, '_index.scss'), posix.join(base, 'index.scss')]
}

/** Résout un import Sass vers un fichier du dépôt ; un import introuvable est refusé. */
export function resoudreImportSass(depuis, cible, existe) {
  const trouve = candidatsSass(depuis, cible).find(existe)
  if (!trouve) throw new Error(`${depuis} : import « ${cible} » introuvable (feuille illisible)`)
  return trouve
}

/**
 * Les règles À PLAT d'une feuille, imports suivis.
 * @param {{ fichier: string, source: string, ligneDebut?: number, lire: (f: string) => string, existe: (f: string) => boolean }} feuille
 * @returns {Array<{ selecteurs: string[], declarations: Array<{ prop: string, valeur: string, genre: string, fichier: string, ligne: number }> }>}
 */
export function reglesDeLaFeuille({ fichier, source, ligneDebut = 1, lire, existe }, dejaLus = new Set()) {
  let racine
  try {
    racine = postcssScss.parse(source, { from: fichier })
  } catch (e) {
    throw new Error(`${fichier} : feuille illisible (${e.reason ?? e.message})`)
  }
  const regles = []
  racine.walkRules((regle) => {
    const selecteurs = selecteursComplets(regle)
    if (!selecteurs) return
    const declarations = []
    for (const noeud of regle.nodes ?? []) {
      if (noeud.type !== 'decl') continue
      const genre = genreDeDeclaration(noeud.prop, noeud.value)
      if (genre) declarations.push({ prop: noeud.prop, valeur: noeud.value, genre, fichier, ligne: ligneDebut + noeud.source.start.line - 1 })
    }
    if (declarations.length) regles.push({ selecteurs, declarations })
  })
  for (const cible of importsScss(racine)) {
    // Un @import de CSS distant (url(), http) n'est pas une feuille du dépôt.
    if (/^(?:https?:|url\()/.test(cible)) continue
    const chemin = resoudreImportSass(fichier, cible, existe)
    if (dejaLus.has(chemin)) continue
    dejaLus.add(chemin)
    regles.push(...reglesDeLaFeuille({ fichier: chemin, source: lire(chemin), lire, existe }, dejaLus))
  }
  return regles
}

/** Retire les enveloppes de portée de Vue (`:deep(x)`, `::v-deep`, `>>>`, `/deep/`) : il reste le sélecteur visé. */
export const sansEnveloppeVue = (selecteur) => selecteur
  .replace(/:(?:deep|global|slotted)\(([^()]*)\)/g, ' $1')
  .replace(/::v-deep|>>>|\/deep\//g, ' ')

/**
 * Le DERNIER composé d'un sélecteur (l'élément que la règle habille) : sa balise et ses classes. Null quand la règle
 * habille un pseudo-élément (::before…) ou un composé sans balise ni classe (`*`, attribut seul) : il ne désigne pas
 * un élément identifiable du gabarit.
 */
export function composeFinal(selecteur) {
  const nu = sansEnveloppeVue(selecteur).trim()
  const parties = nu.split(/\s*[>+~]\s*|\s+/).filter(Boolean)
  const dernier = parties.at(-1) ?? ''
  if (/::[\w-]+/.test(dernier)) return null
  // Le seul attribut lu est `type` (une case à cocher n'est pas un champ texte) ; les autres n'excluent rien.
  const type = dernier.match(/\[type\s*=\s*['"]?([\w-]+)['"]?\s*\]/i)?.[1]?.toLowerCase() ?? null
  const sansPseudo = dernier.replace(/:[\w-]+(?:\([^)]*\))?/g, '').replace(/\[[^\]]*\]/g, '')
  const balise = sansPseudo.match(/^[a-zA-Z][\w-]*/)?.[0]?.toLowerCase() ?? null
  const classes = [...sansPseudo.matchAll(/\.((?:\\.|[\w-])+)/g)].map((m) => m[1].replace(/\\/g, ''))
  if (!balise && !classes.length) return null
  return { balise, classes, type }
}

/**
 * Vrai quand un composé habille l'élément : même balise si elle est nommée, toutes ses classes portées, et même
 * `type` s'il en exige un (un <input> sans type statique est un champ texte).
 */
export function composeHabille(compose, element) {
  if (compose.balise && compose.balise !== element.balise) return false
  if (compose.type && compose.type !== (element.type ?? (element.balise === 'input' ? 'text' : null))) return false
  return compose.classes.every((c) => element.classes.has(c))
}

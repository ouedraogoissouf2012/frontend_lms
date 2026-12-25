// #892 — les constats du parcours « tiroir ☰ et en-tête du téléphone », purs pour être testés
// (tests/unit/e2eTiroirMobile892.test.js). Le parcours est e2e/parcours-tiroir-mobile.mjs.
//
// Pour chacun des cinq rôles (supradmin, admin, coordinateur, enseignant, apprenant), au téléphone (390px), dans les
// deux thèmes :
//   - l'en-tête : la cloche et l'avatar sont côte à côte, sur UNE ligne (leurs centres à la même hauteur, l'avatar à
//     droite de la cloche), et tiennent dans la hauteur de l'en-tête (ils ne débordent pas sur la page). Les boîtes
//     sont celles de ce qui SE VOIT (le pictogramme de la cloche, le rond des initiales), non la zone tactile de 44px :
//     celle-ci dépasse de l'en-tête d'environ 1,5px à cause de sa marge haute (safe-area, hors #892) ;
//   - le tiroir ☰ : il s'ouvre, et chaque titre de section qu'il affiche est suivi d'au moins une entrée (un titre
//     sans entrée, « Navigation » de l'admin, tiroir du supradmin, est rouge).
// Les sections sont lues par leurs TITRES (h1 à h6) et les entrées (liens, boutons) qui les suivent jusqu'au titre
// suivant : le constat ne dépend d'aucun nom de classe du tiroir.

export const TELEPHONE_892 = Object.freeze({ nom: 'telephone', width: 390, height: 844 })
export const THEMES_892 = Object.freeze([Object.freeze({ nom: 'clair', sombre: false }), Object.freeze({ nom: 'sombre', sombre: true })])
export const ROLES_892 = Object.freeze(['supradmin', 'admin', 'coordinateur', 'enseignant', 'etudiant'])
/** Écart toléré (px) entre les centres verticaux de la cloche et de l'avatar : au-delà, ils ne sont plus sur une ligne. */
export const ECART_LIGNE_MAX_892 = 4

/** Le nom d'une capture, le même avant et après : `tiroir-mobile/<rôle>_<vue>_telephone_<thème>.png`. */
export const nomDeCapture = (role, vue, theme) => `tiroir-mobile/${role}_${vue}_telephone_${theme}.png`

const court = (v) => String(v ?? '(rien)').replace(/\s+/g, ' ').trim().slice(0, 240) || '(rien)'
const constat = (libelle, vert, valeur) => ({ libelle, vert: Boolean(vert), ...(vert ? {} : { lu: court(valeur) }) })
const r = (n) => Math.round(n)
const boite = (b) => `${r(b.gauche)},${r(b.haut)} ${r(b.largeur)}×${r(b.hauteur)}`

/**
 * Les constats de l'en-tête du téléphone.
 * @param {null|{ barre: Boite, cloche: Boite|null, avatar: Boite|null }} entete null : aucun en-tête du téléphone
 * @typedef {{ gauche: number, haut: number, largeur: number, hauteur: number }} Boite
 * @returns {{ libelle: string, vert: boolean, lu?: string }[]}
 */
export function constaterLEnTete(entete) {
  if (!entete) return [constat('l’en-tête du téléphone est affiché', false, 'aucun header.mobile-header')]
  const { barre, cloche, avatar } = entete
  const presents = Boolean(cloche && avatar)
  const out = [constat('la cloche et l’avatar sont dans l’en-tête', presents, `cloche : ${cloche ? 'oui' : 'non'} ; avatar : ${avatar ? 'oui' : 'non'}`)]
  if (!presents) return out
  const centre = (b) => b.haut + b.hauteur / 2
  const ecart = Math.abs(centre(cloche) - centre(avatar))
  const lu = `cloche ${boite(cloche)} ; avatar ${boite(avatar)}`
  out.push(constat('la cloche et l’avatar côte à côte, sur une seule ligne',
    ecart <= ECART_LIGNE_MAX_892 && cloche.gauche + cloche.largeur <= avatar.gauche, `${lu} (centres à ${r(ecart)}px l’un de l’autre)`))
  const dedans = (b) => b.haut >= barre.haut - 0.5 && b.haut + b.hauteur <= barre.haut + barre.hauteur + 0.5
  out.push(constat('la cloche et l’avatar tiennent dans la hauteur de l’en-tête',
    dedans(cloche) && dedans(avatar), `${lu} ; en-tête ${boite(barre)}`))
  return out
}

/**
 * Les constats du tiroir ☰ ouvert.
 * @param {null|{ titre: string, entrees: string[] }[]} sections les sections lues dans l'ordre (null : le tiroir ne
 *   s'est pas ouvert) ; `entrees` : les textes des liens et boutons qui suivent le titre, jusqu'au titre suivant
 * @returns {{ libelle: string, vert: boolean, lu?: string }[]}
 */
export function constaterLeTiroir(sections) {
  if (sections === null) return [constat('le tiroir ☰ s’ouvre', false, 'aucun .mobile-sidebar')]
  const out = [constat('le tiroir ☰ s’ouvre', true)]
  for (const { titre, entrees } of sections) {
    out.push(constat(`la section « ${court(titre)} » a au moins une entrée`, entrees.length > 0, `${entrees.length} entrée`))
  }
  return out
}

/**
 * Le résumé : une section par rôle ; un rôle non joué, ou un échec du parcours, est ROUGE avec sa raison.
 * @param {{ role: string, vue: string, theme: string, constats: { libelle: string, vert: boolean, lu?: string }[] }[]} resultats
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumer(resultats, { echecs = [] } = {}) {
  const lignes = ['### Tiroir ☰ et en-tête du téléphone (#892)', '']
  let vert = echecs.length === 0
  for (const e of echecs) lignes.push(`- ROUGE : ${e}`)
  for (const role of ROLES_892) {
    if (!resultats.some((x) => x.role === role)) {
      vert = false
      lignes.push(`- ROUGE : le rôle ${role} n’a pas été joué`)
    }
  }
  if (lignes.length > 2) lignes.push('')
  for (const x of resultats) {
    lignes.push(`#### ${x.role}, ${x.vue}, ${x.theme}`)
    if (!x.constats.length) {
      vert = false
      lignes.push('- ROUGE : aucun constat')
    }
    for (const c of x.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle}${c.lu !== undefined ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push(`Captures : \`captures/tiroir-mobile/<rôle>_{en-tete,tiroir}_telephone_{clair,sombre}.png\`. Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

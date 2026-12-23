// #855 (remarque n° 5 du test 2) — les constats du parcours « le tableau de bord de l'apprenant sans N/A »
// (e2e/parcours-sans-na.mjs), purs pour être testés.
//
// L'apprenant de l'école LMS ouvre /student/dashboard. Une valeur absente se dit en français : la moyenne est un nombre
// ou « Pas encore de moyenne », le taux de présence un pourcentage ou « Pas encore mesuré », et aucun « N/A » n'est
// affiché (texte rendu, `title`, `aria-label`). Le titre de l'écran est « Tableau de bord ». Chaque valeur se lit en
// clair et en sombre (contraste ≥ 4,5:1 sur son premier fond opaque).
import { CONTRASTE_TEXTE_MIN, contrasteDuTexte } from './pages-acces.mjs'

export const SIGLE = /(?<![\p{L}\p{N}_])N\/A(?![\p{L}\p{N}_])/u
export const TITRE = 'Tableau de bord'
export const SANS_MOYENNE = 'Pas encore de moyenne'
export const SANS_PRESENCE = 'Pas encore mesuré'
export const THEMES = Object.freeze([Object.freeze({ nom: 'clair', sombre: false }), Object.freeze({ nom: 'sombre', sombre: true })])

/** Le nom d'une capture, le même avant et après : `captures/sans-na/tableau-de-bord_<taille>_<thème>.png`. */
export const nomDeCapture = (taille, theme) => `tableau-de-bord_${taille}_${theme}.png`

const NOMBRE = /^\d+(?:[.,]\d+)?$/
const POURCENT = /^\d+(?:[.,]\d+)?\s?%$/

/**
 * Les constats d'une lecture de l'écran, à une taille et dans un thème.
 * @param {{ titre: string, texte: string, attributs: string[], moyenne: string|null, presence: string|null,
 *   valeurs: { texte: string, couleur: string, fond: string|null }[] }} lu
 * @returns {{ libelle: string, vert: boolean, lu?: string }[]}
 */
export function constater(lu) {
  const constat = (libelle, vert, valeur) => ({ libelle, vert, ...(vert ? {} : { lu: String(valeur ?? '(rien)').slice(0, 160) }) })
  const sigleTexte = lu.texte.match(SIGLE)
  const sigleAttribut = lu.attributs.find((a) => SIGLE.test(a))
  const illisibles = lu.valeurs
    .map((v) => ({ ...v, rapport: contrasteDuTexte(v) }))
    .filter((v) => v.rapport === null || v.rapport < CONTRASTE_TEXTE_MIN)
  return [
    constat(`le titre est « ${TITRE} »`, lu.titre === TITRE, lu.titre),
    constat('aucun « N/A » dans le texte affiché', !sigleTexte, sigleTexte && lu.texte.slice(Math.max(0, sigleTexte.index - 60), sigleTexte.index + 20)),
    constat('aucun « N/A » dans un title ou un aria-label', !sigleAttribut, sigleAttribut),
    constat(`la moyenne est un nombre ou « ${SANS_MOYENNE} »`, lu.moyenne === SANS_MOYENNE || NOMBRE.test(lu.moyenne ?? ''), lu.moyenne),
    constat(`le taux de présence est un pourcentage ou « ${SANS_PRESENCE} »`, lu.presence === SANS_PRESENCE || POURCENT.test(lu.presence ?? ''), lu.presence),
    constat(`chaque valeur se lit (≥ ${CONTRASTE_TEXTE_MIN}:1)`, lu.valeurs.length > 0 && illisibles.length === 0,
      lu.valeurs.length ? illisibles.map((v) => `« ${v.texte} » ${v.rapport ?? 'non mesurable'}:1 (${v.couleur} sur ${v.fond})`).join(' ; ') : 'aucune valeur lue'),
  ]
}

/**
 * Le résumé : une section par taille et thème ; un échec du parcours est ROUGE avec sa raison.
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumer(resultats) {
  const lignes = ['### Le tableau de bord de l’apprenant sans « N/A » (#855)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}, ${r.theme}`)
    if (r.echec) { vert = false; lignes.push(`- ROUGE : ${r.echec}`) }
    for (const c of r.constats ?? []) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle}${c.lu !== undefined ? ` — lu : « ${c.lu} »` : ''}`)
    }
    if (r.moyenne !== undefined) lignes.push(`- lu : moyenne « ${r.moyenne} », présence « ${r.presence} »`)
    lignes.push('')
  }
  lignes.push('Captures : `captures/sans-na/tableau-de-bord_{grand,telephone}_{clair,sombre}.png`. Verdict : ' + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

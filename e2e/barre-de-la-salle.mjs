// #900 — les constats du parcours « la barre de la salle au téléphone » (e2e/parcours-barre-de-la-salle.mjs), purs pour
// être testés (tests/unit/e2eBarreDeLaSalle900.test.js). Le parcours mesure l'écran ; ce module dit ce qui est attendu.

export const LISIBLE = 'lisible et cliquable'
export const AUCUN_CHEVAUCHEMENT = 'aucun chevauchement'
export const CIBLE_MIN_PX = 44
export const LIBELLE_ARRETER = "Arrêter l'enregistrement"
export const LIBELLE_QUITTER = 'Quitter le cours'

const propre = (texte) => String(texte ?? '').replace(/\s+/g, ' ').trim()
const arrondi = (n) => Math.round(Number(n) || 0)

/**
 * Un bouton de la barre, tel qu'il est mesuré : `rect` (getBoundingClientRect), `contenu` (scrollWidth, scrollHeight),
 * `boite` (clientWidth, clientHeight), `couvert` (un autre élément en son centre).
 * Les défauts sont listés ; sans défaut : LISIBLE. `cible` : la cible tactile minimale exigée (téléphone).
 * @param {{ rect: object, contenu: {largeur: number, hauteur: number}, boite: {largeur: number, hauteur: number}, couvert: boolean }|null} m
 * @param {{ largeur: number, hauteur: number }} vue
 * @param {{ cible?: number }} [options]
 */
export function lectureDuBouton(m, vue, { cible = 0 } = {}) {
  if (!m?.rect || !(m.rect.width > 0) || !(m.rect.height > 0)) return 'absent'
  const { rect } = m
  const defauts = []
  if (rect.left < -0.5 || rect.top < -0.5 || rect.right > vue.largeur + 0.5 || rect.bottom > vue.hauteur + 0.5) {
    defauts.push(`hors de l’écran (gauche ${arrondi(rect.left)}, droite ${arrondi(rect.right)}, écran ${vue.largeur})`)
  }
  if (m.contenu.largeur > m.boite.largeur + 1 || m.contenu.hauteur > m.boite.hauteur + 1) {
    defauts.push(`texte coupé (contenu ${arrondi(m.contenu.largeur)}×${arrondi(m.contenu.hauteur)}, boîte ${arrondi(m.boite.largeur)}×${arrondi(m.boite.hauteur)})`)
  }
  if (m.couvert) defauts.push('recouvert par un autre élément')
  if (cible && (rect.width < cible - 0.5 || rect.height < cible - 0.5)) {
    defauts.push(`cible trop petite (${arrondi(rect.width)}×${arrondi(rect.height)} < ${cible}×${cible})`)
  }
  return defauts.length ? defauts.join(' ; ') : LISIBLE
}

/** Deux rectangles se chevauchent-ils (au-delà d'un demi-pixel) ? */
export function lectureDuChevauchement(a, b) {
  if (!a || !b) return 'mesure absente'
  const recouvre = a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5
  return recouvre ? 'les deux boutons se chevauchent' : AUCUN_CHEVAUCHEMENT
}

export const lectureDuLibelle = (texte) => propre(texte) || 'aucun libellé'

/** Ce que la barre doit montrer, par taille. La cible de 44 px n'est exigée qu'au téléphone (l'issue). */
export function constatsBarre(taille) {
  const ou = taille === 'grand' ? 'grand écran' : 'téléphone'
  return [
    { libelle: `${ou} : le bouton d’enregistrement dit « ${LIBELLE_ARRETER} »`, ou: 'libelleArreter', attendu: LIBELLE_ARRETER },
    { libelle: `${ou} : « ${LIBELLE_ARRETER} » lisible et cliquable`, ou: 'arreter', attendu: LISIBLE },
    { libelle: `${ou} : « ${LIBELLE_QUITTER} » lisible et cliquable`, ou: 'quitter', attendu: LISIBLE },
    { libelle: `${ou} : les deux boutons ne se chevauchent pas`, ou: 'chevauchement', attendu: AUCUN_CHEVAUCHEMENT },
  ]
}

/** Un constat n'est vert que sur une lecture EXACTEMENT égale à l'attendu. */
export function constater(constats, lectures) {
  return constats.map(({ libelle, ou, attendu }) => {
    const lu = propre(lectures[ou])
    const vert = lu === attendu
    return vert ? { libelle, attendu, vert } : { libelle, attendu, vert, lu: lu || 'rien de lu' }
  })
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison.
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumeBarre(resultats) {
  const lignes = ['### La barre de la salle, lisible au téléphone (#900)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    if (!r.constats?.length) vert = false
    for (const c of r.constats ?? []) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} (${c.attendu})${c.lu ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/barre-de-la-salle/barre_{grand,telephone}_{clair,sombre}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

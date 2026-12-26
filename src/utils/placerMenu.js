/**
 * #873 — la place d'un menu déroulant dans la fenêtre, en position fixe (pur, testé : tests/unit/placerMenu873.test.js).
 *
 * Le menu s'ouvre SOUS son bouton, aligné sur son bord droit ; il ne sort JAMAIS de la fenêtre :
 * - à l'horizontale, il est ramené entre les deux marges (un bouton contre un bord, à 390 px) ; plus large que la
 *   fenêtre, il prend la largeur disponible ;
 * - à la verticale, il s'ouvre AU-DESSUS quand la place manque dessous (la dernière ligne d'une liste) ; ni l'un ni
 *   l'autre, il est ramené dans la fenêtre, et commence à la marge du haut s'il est plus haut qu'elle.
 *
 * @param {{ ancre: { gauche: number, haut: number, droite: number, bas: number },
 *           menu: { largeur: number, hauteur: number },
 *           fenetre: { largeur: number, hauteur: number },
 *           marge?: number, ecart?: number }} quoi
 * @returns {{ haut: number, gauche: number, largeur: number }} en pixels, relatifs à la fenêtre
 */
export function placerMenu({ ancre, menu, fenetre, marge = 8, ecart = 4 }) {
  const largeur = Math.max(0, Math.min(menu.largeur, fenetre.largeur - 2 * marge))
  const gauche = Math.max(marge, Math.min(ancre.droite - largeur, fenetre.largeur - marge - largeur))

  const dessous = ancre.bas + ecart
  const dessus = ancre.haut - ecart - menu.hauteur
  const basDeLaFenetre = fenetre.hauteur - marge
  let haut
  if (dessous + menu.hauteur <= basDeLaFenetre) haut = dessous
  else if (dessus >= marge) haut = dessus
  else haut = Math.max(marge, Math.min(dessous, basDeLaFenetre - menu.hauteur))

  return { haut, gauche, largeur }
}

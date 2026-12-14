// #786 / #787 — les tableaux en cartes au téléphone : les mesures communes aux parcours « la page des matières » et
// « la page des utilisateurs ». Les fonctions pures sont testées (tests/unit/e2eCartesAuTelephone.test.js) ; la mesure
// sur la page réelle les applique.
//
// Avant : la règle mobile globale `table { min-width: 600px !important }` (src/assets/styles/mobile/_tables.css) gardait
// les tableaux à 600 px dans un écran de 390 : « Modifier » démarrait hors de l'écran (matières, cadre qui défile) ;
// le rôle, le statut et les actions étaient coupés (comptes, cadre `overflow: hidden`).

/**
 * Vrai si l'arbre d'accessibilité de Chromium garde un TABLEAU : un rôle `table`, au moins deux lignes (l'en-tête et
 * une donnée) et au moins une cellule. Une ligne passée en `display: block` peut perdre ce rôle : on le mesure.
 * @param {Array<string|undefined>} roles les rôles des nœuds non ignorés
 */
export function semantiqueDeTableau(roles) {
  const compte = (r) => roles.filter((x) => x === r).length
  return compte('table') >= 1 && compte('row') >= 2 && compte('cell') + compte('gridcell') >= 1
}

/**
 * Vrai si chaque boîte existe, a une largeur, et tient entière entre 0 et la largeur de la fenêtre (une demi-unité de
 * tolérance pour l'arrondi). Une liste vide n'est pas « dans l'écran » : rien n'a été trouvé.
 * @param {Array<{x:number,width:number}|null>} boites
 * @param {number} largeur
 */
export function dansLEcran(boites, largeur) {
  return boites.length > 0
    && boites.every((b) => Boolean(b) && b.width > 0 && b.x >= -0.5 && b.x + b.width <= largeur + 0.5)
}

/**
 * Les mesures sur la page réelle.
 * - `debordePage` : la page défile-t-elle à l'horizontale ?
 * - `debordeTableau` : le tableau est-il plus large que son cadre ? (`null` : tableau introuvable)
 * - `actionsDansLEcran` : chaque cible (« Modifier », le rôle, le statut, une action) tient-elle dans l'écran ?
 * - `semantique` : l'arbre d'accessibilité de Chromium (CDP, celui que lit un lecteur d'écran) garde-t-il un tableau ?
 * @param {import('playwright').Page} page
 * @param {{ tableau: string, cibles: import('playwright').Locator[] }} quoi
 */
export async function mesurerCartes(page, { tableau, cibles }) {
  const { debordePage, debordeTableau, largeur } = await page.evaluate((selecteur) => {
    const t = document.querySelector(selecteur)
    return {
      debordePage: document.documentElement.scrollWidth > window.innerWidth,
      debordeTableau: t ? t.getBoundingClientRect().width > t.parentElement.clientWidth + 1 : null,
      largeur: window.innerWidth,
    }
  }, tableau)
  const boites = await Promise.all(cibles.map((c) => c.boundingBox().catch(() => null)))
  const cdp = await page.context().newCDPSession(page)
  try {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree')
    const roles = nodes.filter((n) => !n.ignored).map((n) => n.role?.value)
    return { debordePage, debordeTableau, actionsDansLEcran: dansLEcran(boites, largeur), semantique: semantiqueDeTableau(roles) }
  } finally {
    await cdp.detach().catch(() => {})
  }
}

/**
 * La liste seule (capture de l'élément), en clair puis en sombre : les cartes au téléphone, le tableau en grand. Le
 * thème est basculé EXACTEMENT comme l'application (`useTheme` : classe `dark` sur <html>, `data-theme`), puis rétabli.
 * @param {import('playwright').Page} page
 * @param {string} cadre le sélecteur du cadre de la liste
 * @param {(theme: 'clair'|'sombre') => string} fichierDe le chemin de la capture pour un thème
 */
export async function capturerLaListe(page, cadre, fichierDe) {
  const basculer = (sombre) => page.evaluate((s) => {
    document.documentElement.classList.toggle('dark', s)
    document.documentElement.setAttribute('data-theme', s ? 'dark' : 'light')
  }, sombre)
  for (const [theme, sombre] of [['clair', false], ['sombre', true]]) {
    await basculer(sombre)
    await page.waitForTimeout(300)
    await page.locator(cadre).first().screenshot({ path: fichierDe(theme) }).catch(() => {})
  }
  await basculer(false)
}

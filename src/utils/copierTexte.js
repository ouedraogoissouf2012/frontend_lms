/**
 * Copier un texte affiché, et savoir ce qui s'est RÉELLEMENT passé (#410, #418). Extrait tel quel de
 * LienActivationEncadre (#868-a), pour servir aussi au code d'inscription (« Copier le code ») sans en faire une copie.
 *
 * DEUX chemins, parce qu'un seul ne couvre pas tous les cas :
 * 1. le presse-papier (`navigator.clipboard.writeText`) ;
 * 2. sinon, sélectionner le champ qui porte le texte, puis `execCommand('copy')`.
 *
 * Le champ se donne de préférence par une FONCTION qui le lit : il est alors lu APRÈS l'attente du presse-papier.
 * Une boîte fermée pendant cette attente (#418) rend « absent », jamais « sélectionné » sur un champ disparu.
 *
 * @param {string} texte le texte à copier
 * @param {(() => HTMLInputElement|HTMLTextAreaElement|null) | HTMLInputElement | HTMLTextAreaElement | null} champ le
 *   champ qui l'affiche (chemin de repli), ou la fonction qui le lit
 * @returns {Promise<'copie' | 'selectionne' | 'absent'>} « absent » : le champ n'existe plus, RIEN n'est sélectionné
 */
export async function copierTexte(texte, champ) {
  return (await ecrireDansLePressePapier(texte)) ? 'copie' : copierParSelection(champ)
}

/**
 * Chemin moderne. Répond « est-ce copié ? », et rien d'autre.
 *
 * Deux échecs y convergent : `navigator.clipboard` est absent hors contexte sécurisé (origine `http://`, adresse IP),
 * et `writeText` REJETTE quand la permission est refusée ou que le document n'a pas le focus.
 *
 * @param {string} texte
 * @returns {Promise<boolean>}
 */
async function ecrireDansLePressePapier(texte) {
  if (!globalThis.navigator?.clipboard) return false

  try {
    await globalThis.navigator.clipboard.writeText(texte)

    return true
  } catch {
    return false
  }
}

/**
 * Chemin de repli : sélectionner le champ, puis `execCommand('copy')`.
 *
 * `execCommand` est déprécié, mais c'est la SEULE voie qui copie encore là où `navigator.clipboard` n'existe pas, et ce
 * cas est réel, pas théorique. MESURÉ dans un Chrome réel sur un contexte non sécurisé (`isSecureContext` faux,
 * `navigator.clipboard` indéfini) : `execCommand('copy')` rend `true`, et un Ctrl+V authentique recolle ensuite le texte
 * au caractère près.
 *
 * La sélection est posée AVANT la copie et laissée en place : si `execCommand` échoue à son tour, l'utilisateur n'a plus
 * qu'un Ctrl+C à faire. Le champ est en lecture seule, le sélectionner ne risque aucune modification.
 *
 * @param {(() => HTMLInputElement|HTMLTextAreaElement|null) | HTMLInputElement | HTMLTextAreaElement | null} champDonne
 * @returns {'copie' | 'selectionne' | 'absent'}
 */
function copierParSelection(champDonne) {
  const champ = typeof champDonne === 'function' ? champDonne() : champDonne
  if (!champ || champ.isConnected === false) return 'absent'

  champ.focus()
  champ.select()

  try {
    return document.execCommand('copy') ? 'copie' : 'selectionne'
  } catch {
    return 'selectionne'
  }
}

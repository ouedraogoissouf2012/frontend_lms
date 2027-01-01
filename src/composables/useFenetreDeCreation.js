import { nextTick, ref } from 'vue'

/**
 * Une fenêtre de création ouverte sur une liste (#867, décision du user du 23/12) : son ouverture, et ce qui suit un
 * succès. La fenêtre se ferme, puis l'écran fait sa suite (`apres` : relire sa liste, retenir ce qui a été créé).
 *
 * À la fermeture, la fenêtre rend le focus au bouton qui l'a ouverte (useFocusDeFenetre). Si ce bouton a disparu avec
 * la relecture (« Créer ma première … » d'un état vide, un bouton d'une annonce remplacée), le focus irait au corps de
 * la page : il est porté sur le bouton de l'en-tête (`boutonNouveau`, sa référence de gabarit).
 *
 * @param {(cree: unknown) => Promise<unknown>|unknown} apres la suite d'un succès, qui reçoit ce que le serveur a créé
 */
export function useFenetreDeCreation(apres) {
  const ouverte = ref(false)
  const boutonNouveau = ref(null)

  function ouvrir() {
    ouverte.value = true
  }

  async function surCreation(cree) {
    ouverte.value = false
    await apres(cree)
    await nextTick()
    const actif = document.activeElement
    if (!actif || actif === document.body || !actif.isConnected) boutonNouveau.value?.focus()
  }

  return { ouverte, boutonNouveau, ouvrir, surCreation }
}

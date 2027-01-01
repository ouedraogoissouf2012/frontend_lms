import { nextTick, ref } from 'vue'

/**
 * La fenêtre « Nouvelle classe » d'un écran de liste (#867-a) : son ouverture, la classe créée à annoncer, et le focus
 * après la relecture. Les deux écrans (« Classes », « Classes et codes d'inscription ») s'en servent à l'identique.
 *
 * Après un succès, la fenêtre rend le focus au bouton qui l'a ouverte. Si ce bouton disparaît avec la relecture (le
 * « Créer ma première classe » de l'état vide), le focus irait au corps de la page : il est porté sur « Nouvelle classe »
 * (`boutonNouvelle`, la référence du bouton de l'en-tête).
 *
 * @param {() => Promise<unknown>|unknown} relire la relecture de la liste de l'écran
 */
export function useNouvelleClasse(relire) {
  const fenetreOuverte = ref(false)
  const classeCreee = ref(null)
  const boutonNouvelle = ref(null)

  function ouvrir() {
    fenetreOuverte.value = true
  }

  async function surCreee(classe) {
    classeCreee.value = classe
    fenetreOuverte.value = false
    await relire()
    await nextTick()
    const actif = document.activeElement
    if (!actif || actif === document.body || !actif.isConnected) boutonNouvelle.value?.focus()
  }

  return { fenetreOuverte, classeCreee, boutonNouvelle, ouvrir, surCreee }
}

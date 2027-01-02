import { ref } from 'vue'
import { useFenetreDeCreation } from '@/composables/useFenetreDeCreation'

/**
 * La fenêtre « Nouvelle classe » d'un écran de liste (#867-a) : son ouverture, la classe créée à annoncer, et le focus
 * après la relecture (useFenetreDeCreation). Les deux écrans (« Classes », « Classes et codes d'inscription ») s'en
 * servent à l'identique ; `boutonNouvelle` est la référence du bouton « Nouvelle classe » de l'en-tête.
 *
 * @param {() => Promise<unknown>|unknown} relire la relecture de la liste de l'écran (appelée SANS argument)
 */
export function useNouvelleClasse(relire) {
  const classeCreee = ref(null)
  const fenetre = useFenetreDeCreation(async (classe) => {
    classeCreee.value = classe
    await relire()
  })

  return {
    fenetreOuverte: fenetre.ouverte,
    classeCreee,
    boutonNouvelle: fenetre.boutonNouveau,
    ouvrir: fenetre.ouvrir,
    surCreee: fenetre.surCreation,
  }
}

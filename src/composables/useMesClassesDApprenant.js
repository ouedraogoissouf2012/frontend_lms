import { ref } from 'vue'
import { lireMesClasses } from '@/services/ficheDeClasse'
import { displayMessage } from '@/services/displayMessage'

/**
 * #913 (F3) : « Mes classes » dans Mes Cours, les classes de l'apprenant (`GET /lms/eleve/classes`), chacune menant
 * à sa fiche. Aucune classe n'est devinée : la liste est celle du serveur, par la règle qui y admet l'apprenant.
 */
export function useMesClassesDApprenant() {
  const classes = ref([])
  const chargement = ref(false)
  const erreur = ref(null)

  async function charger() {
    chargement.value = true
    erreur.value = null
    try {
      classes.value = await lireMesClasses()
    } catch (err) {
      classes.value = []
      erreur.value = displayMessage(err, 'Vos classes n’ont pas pu être chargées.')
    } finally {
      chargement.value = false
    }
  }

  return { classes, chargement, erreur, charger }
}

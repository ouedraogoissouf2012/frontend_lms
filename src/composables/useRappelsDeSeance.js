import { ref } from 'vue'
import { lireMesRappels, reglerMesRappels } from '@/services/preferencesDeNotification'
import { toast } from '@/composables/useToast'
import { estPannePassagere } from '@/utils/pannePassagere'

/**
 * L'interrupteur « rappels de séance » des Paramètres (front#914, lms_backend#1936, décision P8 : un seul interrupteur
 * par compte, enregistré sur le serveur).
 *
 * - `actifs` vaut `null` tant que le serveur n'a pas répondu : l'interrupteur reste désactivé, aucune valeur n'est
 *   inventée. Une lecture en échec le dit (`erreurDeLecture`) ; « Réessayer » n'est offert que sur une panne
 *   passagère (`peutReessayer`, {@link estPannePassagere}), jamais sur un refus que réessayer ne changera pas.
 * - Un choix n'est annoncé qu'APRÈS la réponse du serveur, avec la valeur qu'il a relue. En échec, l'interrupteur
 *   revient à l'état d'avant et l'erreur est dite : rien n'est annoncé comme enregistré sans l'être.
 * - Aucun `localStorage` : la seule source est le serveur.
 */
export const TEXTES_RAPPELS = Object.freeze({
  lectureImpossible: 'Vos rappels de séance n’ont pas pu être lus.',
  ecritureImpossible: 'Votre choix n’a pas été enregistré. Réessayez.',
  actives: 'Rappels de séance activés.',
  desactives: 'Rappels de séance désactivés.',
})

export function useRappelsDeSeance() {
  const actifs = ref(null)
  const enCours = ref(false)
  const erreurDeLecture = ref(null)
  const peutReessayer = ref(false)

  async function charger() {
    erreurDeLecture.value = null
    peutReessayer.value = false
    try {
      actifs.value = await lireMesRappels()
    } catch (e) {
      erreurDeLecture.value = e?.userMessage || TEXTES_RAPPELS.lectureImpossible
      peutReessayer.value = estPannePassagere(e)
    }
  }

  /** @param {boolean} voulus */
  async function regler(voulus) {
    if (enCours.value || actifs.value === null) return
    const avant = actifs.value
    actifs.value = voulus
    enCours.value = true
    try {
      actifs.value = await reglerMesRappels(voulus)
      toast.success(actifs.value ? TEXTES_RAPPELS.actives : TEXTES_RAPPELS.desactives)
    } catch (e) {
      actifs.value = avant
      toast.error(e?.userMessage || TEXTES_RAPPELS.ecritureImpossible)
    } finally {
      enCours.value = false
    }
  }

  return { actifs, enCours, erreurDeLecture, peutReessayer, charger, regler }
}

import { reactive } from 'vue'
import { useDemarrerEtEntrer } from '@/composables/useDemarrerEtEntrer'
import { useTrackedVisioJoin } from '@/composables/useTrackedVisioJoin'
import { displayMessage } from '@/services/displayMessage'

/** Les attentes de #857, les mêmes partout : à l'endroit du bouton, pendant le vol. */
export const ATTENTE_DEMARRAGE = 'Démarrage de la visio…'
export const ATTENTE_OUVERTURE = 'Ouverture de la visio…'

/** La clé d'injection de l'état : le pied d'événement du calendrier le lit sous SON bouton. */
export const CLE_ENTREE_EN_VISIO = Symbol('entreeEnVisio')

const PAS_ENCORE_ACTIVE = "La visio n'est pas encore active. Attendez que l'enseignant la démarre."

/**
 * #883 — démarrer, ou rejoindre, la visio d'une séance, avec l'attente et le refus À L'ENDROIT DU BOUTON.
 *
 * Les calendriers (TeacherSchedule, StudentSchedule) annonçaient un refus par un toast, hors de vue du bouton touché.
 * L'état est désormais tenu ici (quelle séance, quelle attente, quel refus) et fourni par injection au pied
 * d'événement (`EventDetailActions`), qui l'affiche sous son bouton. Le démarrage passe par la suite commune
 * `useDemarrerEtEntrer` (#857), l'entrée par `useTrackedVisioJoin`.
 *
 * Ce code s'exécute depuis un gestionnaire d'interface : un refus est rangé dans l'état, jamais propagé.
 *
 * @param {{ nomParDefaut: string, nom?: () => (string|undefined) }} options
 */
export function useEntreeEnVisio({ nomParDefaut, nom = () => undefined }) {
  const { demarrerEtEntrer } = useDemarrerEtEntrer({ repli: 'Impossible de démarrer la visio', nomParDefaut })
  const { joinTrackedVisio } = useTrackedVisioJoin(nomParDefaut)
  const etat = reactive({ seanceId: null, attente: null, erreur: null })

  async function enVol(seance, attente, geste, motif) {
    if (etat.attente) return false
    Object.assign(etat, { seanceId: seance?.id ?? null, attente, erreur: null })
    try {
      await geste()
      return true
    } catch (error) {
      console.error('[EntreeEnVisio] Entrée refusée :', error)
      etat.erreur = motif(error)
      return false
    } finally {
      etat.attente = null
    }
  }

  const demarrer = (seance) => enVol(seance, ATTENTE_DEMARRAGE, () => demarrerEtEntrer(seance.id),
    (error) => displayMessage(error, 'Erreur lors du démarrage de la visio'))

  const entrer = (seance) => enVol(seance, ATTENTE_OUVERTURE,
    () => joinTrackedVisio(seance, { displayName: nom() || nomParDefaut }),
    (error) => (error?.response?.status === 400
      ? PAS_ENCORE_ACTIVE
      : displayMessage(error, 'Erreur lors de la connexion à la visio')))

  return { etat, demarrer, entrer }
}

import { getCurrentScope, onScopeDispose, ref } from 'vue'
import { extractList } from '@/utils/apiList'
import { envoiAcheve } from '@/utils/envoiDuLien'
import { schoolRequestsService } from '@/services/schoolRequests'

/**
 * #781 (D2) — les instants, comptés depuis la validation, où un envoi encore « en file » est relu. Bornés : quatre
 * lectures au plus, puis l'écran propose « Actualiser l'état ».
 */
export const RELECTURES_MS = Object.freeze([5000, 10000, 20000, 40000])

/**
 * #781 (D2) — suit l'envoi du lien d'activation d'une validation, tant qu'il est « en file ».
 *
 * Le serveur n'expose pas une demande seule : l'état se relit sur la première page des demandes validées
 * (`GET ?statut=validee`, la décision la plus récente d'abord), où la demande qu'on vient de valider se trouve.
 * Une lecture ratée, ou une demande absente de la page, garde le DERNIER état connu : jamais un état inventé.
 *
 * @param {import('vue').Ref<null|{id:number, adresse:string|null, envoi:{etat:string|null, le:string|null}}>} validation
 *   l'état de la validation affichée ; ce suivi n'en remplace que `envoi`.
 */
export function useSuiviDeLEnvoi(validation) {
  /** Les quatre lectures ont eu lieu, et l'envoi est toujours en file. */
  const suiviEpuise = ref(false)
  /** Une relecture demandée (« Actualiser l'état ») a échoué : c'est dit, jamais tu. */
  const alerteDuSuivi = ref('')
  let minuteur = null
  // Chaque suivi porte un numéro : une lecture lancée avant « Terminer » ne réécrit pas l'encadré d'après.
  let tour = 0

  function arreter() {
    clearTimeout(minuteur)
    minuteur = null
    tour += 1
    suiviEpuise.value = false
    alerteDuSuivi.value = ''
  }

  /** Démarre le suivi d'une validation qui vient d'aboutir, s'il y a un courriel en file. */
  function suivre() {
    arreter()
    if (!validation.value?.adresse || validation.value.envoi?.etat !== 'en_file') return
    planifier(0, tour)
  }

  function planifier(rang, numero) {
    const attente = RELECTURES_MS[rang] - (rang ? RELECTURES_MS[rang - 1] : 0)
    minuteur = setTimeout(async () => {
      await relire(numero)
      if (numero !== tour || envoiAcheve(validation.value?.envoi)) return
      if (rang + 1 < RELECTURES_MS.length) planifier(rang + 1, numero)
      else suiviEpuise.value = true
    }, attente)
  }

  /** @returns {Promise<boolean>} la lecture a abouti (la demande lue ou non sur la page) */
  async function relire(numero) {
    const id = validation.value?.id
    try {
      const reponse = await schoolRequestsService.traitees('validee', 1)
      if (numero !== tour || !validation.value) return false
      const envoi = extractList(reponse).find((d) => d.id === id)?.activation_envoi
      if (envoi) validation.value = { ...validation.value, envoi: { etat: envoi.etat ?? null, le: envoi.le ?? null } }
      return true
    } catch {
      return false
    }
  }

  /** « Actualiser l'état » : une lecture, à la demande. */
  async function actualiser() {
    const numero = tour
    alerteDuSuivi.value = ''
    const lue = await relire(numero)
    if (numero !== tour) return
    if (!lue) alerteDuSuivi.value = "L'état de l'envoi n'a pas pu être relu. Réessayez dans un instant."
    if (envoiAcheve(validation.value?.envoi)) suiviEpuise.value = false
  }

  // Quitter l'écran arrête le suivi ; hors d'un composant (tests du composable), « Terminer » l'arrête.
  if (getCurrentScope()) onScopeDispose(arreter)

  return { suiviEpuise, alerteDuSuivi, suivre, arreter, actualiser }
}

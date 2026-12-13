import { computed, ref } from 'vue'
import { extractList } from '@/utils/apiList'
import { schoolRequestsService } from '@/services/schoolRequests'

export function useAdminSchoolRequests() {
  const demandes = ref([])
  const loading = ref(false)
  const error = ref('')
  const page = ref(1)
  const lastPage = ref(1)
  // #779 : le nombre de demandes en attente, tel que le serveur le compte (`meta.total`). `null` quand il ne le dit
  // pas et que la liste tient sur plusieurs pages : l'écran n'affiche alors aucun nombre, jamais un nombre deviné.
  const total = ref(null)
  // #779 (D3) : un refus raté se dit DANS la fenêtre du refus, pas dans le bandeau de la page, caché derrière elle.
  const erreurRefus = ref('')
  const lienActivation = ref('')
  const messageValidation = ref('')
  // B1 (revue de #449) : le lien n'existe qu'APRÈS l'attente. Une validation EN VOL bloque
  // donc toute autre validation, et chaque demande suit SON état occupé : un identifiant
  // unique pour la page réactivait les boutons d'une demande encore en vol.
  const validationEnVol = ref(false)
  const occupees = ref(new Set())

  const estOccupee = (id) => occupees.value.has(id)
  function occuper(id) { occupees.value = new Set(occupees.value).add(id) }
  function liberer(id) {
    const reste = new Set(occupees.value)
    reste.delete(id)
    occupees.value = reste
  }
  /**
   * Seule règle de validation : la vue s'en sert pour aria-disabled ET pour sa garde.
   * `!loading` : une liste lue AVANT la validation et rendue APRÈS ferait réapparaître la
   * demande validée (course inverse de celle que load() refuse pendant le vol).
   */
  const peutValider = (id) => !loading.value && !validationEnVol.value && !lienActivation.value && !estOccupee(id)
  const peutRefuser = (id) => !estOccupee(id)
  /**
   * Ce qui interdit de quitter ou de recharger l'écran SANS confirmation : un lien affiché,
   * ou une validation EN VOL (le serveur a pu émettre le jeton, le lien n'est pas encore là :
   * un état écrit après l'await ne garde rien pendant l'await). `null` : rien à retenir.
   */
  const motifRetenue = computed(() => {
    if (validationEnVol.value) return 'validation'
    return lienActivation.value ? 'lien' : null
  })

  async function load(cible = page.value) {
    // Remarque 6 : une liste relue pendant la validation de A la faisait réapparaître.
    if (validationEnVol.value) return false
    loading.value = true
    error.value = ''
    try {
      const response = await schoolRequestsService.list(cible)
      demandes.value = extractList(response)
      page.value = response.meta?.current_page ?? cible
      lastPage.value = response.meta?.last_page ?? 1
      total.value = compterLesDemandes(response.meta, demandes.value.length)
      return true
    } catch (err) {
      error.value = err.userMessage || 'Impossible de charger les demandes.'
      demandes.value = []
      return false
    } finally {
      loading.value = false
    }
  }

  /** Une demande tranchée quitte la liste : le compte suit, sans relire le serveur. */
  function retirer(id) {
    demandes.value = demandes.value.filter((d) => d.id !== id)
    if (typeof total.value === 'number') total.value = Math.max(0, total.value - 1)
  }

  function effacerErreurRefus() {
    erreurRefus.value = ''
  }

  function fermerLien() {
    lienActivation.value = ''
    messageValidation.value = ''
  }

  async function valider(id, slug) {
    // #418 : un lien affiché est un SECRET que rien ne permet de réémettre
    // (ActivationTokenService::emettre n'est appelé qu'à la validation). Valider une
    // autre demande l'effaçait : refusé tant qu'il n'a pas été marqué transmis.
    if (!peutValider(id)) return false
    validationEnVol.value = true
    occuper(id)
    error.value = ''
    try {
      const response = await schoolRequestsService.validate(id, slug)
      lienActivation.value = response.data?.activation_url || ''
      messageValidation.value = 'École ouverte. Transmettez le lien : il ne sera plus affiché.'
      retirer(id)
      return true
    } catch (err) {
      error.value = err.userMessage || 'La validation a échoué.'
      return false
    } finally {
      validationEnVol.value = false
      liberer(id)
    }
  }

  async function refuser(id, motif) {
    if (!peutRefuser(id)) return false
    occuper(id)
    erreurRefus.value = ''
    try {
      await schoolRequestsService.refuse(id, motif)
      retirer(id)
      return true
    } catch (err) {
      erreurRefus.value = err.userMessage || 'Le refus a échoué.'
      return false
    } finally {
      liberer(id)
    }
  }

  return {
    demandes,
    loading,
    error,
    page,
    lastPage,
    total,
    erreurRefus,
    estOccupee,
    peutValider,
    peutRefuser,
    motifRetenue,
    lienActivation,
    messageValidation,
    load,
    valider,
    refuser,
    effacerErreurRefus,
    fermerLien,
  }
}

/**
 * Le nombre total de demandes : celui du serveur s'il le donne ; sinon la longueur de la liste, seulement quand elle
 * tient sur une page (elle est alors complète) ; sinon `null`.
 */
function compterLesDemandes(meta, longueur) {
  if (Number.isInteger(meta?.total)) return meta.total

  return (meta?.last_page ?? 1) <= 1 ? longueur : null
}

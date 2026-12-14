import { computed, ref } from 'vue'
import { extractList } from '@/utils/apiList'
import { repartirErreurs } from '@/utils/erreursDuServeur'
import { longueurCommeLeServeur } from '@/utils/texteCommeLeServeur'
import { defautDeLIdentifiant } from '@/utils/identifiantEcole'
import { schoolRequestsService } from '@/services/schoolRequests'
import { useSuiviDeLEnvoi } from '@/composables/useSuiviDeLEnvoi'

/**
 * #780 — la règle du motif de refus, celle du serveur (RefuseSchoolRequestRequest.php:30, `min:10|max:2000`), comptée
 * comme il la compte : texte élagué, en caractères (R4 de components/ui/README.md).
 */
export const MOTIF_REFUS = Object.freeze({ min: 10, max: 2000 })
export const REGLE_DU_MOTIF = '10 caractères au moins (2 000 au plus).'

/** @returns {string} ce qui ne va pas dans le motif, ou '' s'il tient la règle */
export function defautDuMotif(motif) {
  const longueur = longueurCommeLeServeur(motif)
  if (longueur < MOTIF_REFUS.min) return 'Le motif doit compter 10 caractères au moins.'
  if (longueur > MOTIF_REFUS.max) return 'Le motif ne doit pas dépasser 2 000 caractères.'

  return ''
}

// #781 (D5) : la règle de l'identifiant vit dans un module pur ; elle est rendue ici avec les autres règles de l'écran.
export { REGLE_IDENTIFIANT, defautDeLIdentifiant } from '@/utils/identifiantEcole'

/** Pas d'erreur de refus : un objet figé, remplacé et jamais modifié en place. */
const SANS_ERREUR = Object.freeze({ motif: '', general: '' })
/** #781 (R2) : pas d'erreur de validation. Une seule validation à la fois : l'erreur nomme SA demande. */
const SANS_ERREUR_VALIDATION = Object.freeze({ id: null, slug: '', general: '' })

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
  // #780 (R2) : l'erreur du motif SOUS le champ, le reste dans l'alerte de la fenêtre.
  const erreursRefus = ref(SANS_ERREUR)
  // #780 (R3) : le refus réussi est dit près du titre, où va le focus ; il s'efface au geste suivant.
  const messageRefus = ref('')
  const lienActivation = ref('')
  // #781 (D1) : ce que la validation a RÉELLEMENT produit — l'école, l'adresse et l'état de l'envoi du lien, et le
  // demandeur à qui le transmettre. L'encadré en tire ses textes (utils/envoiDuLien) ; `null` sans encadré.
  const validation = ref(null)
  const erreursValidation = ref(SANS_ERREUR_VALIDATION)
  const suivi = useSuiviDeLEnvoi(validation)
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
    messageRefus.value = ''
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
    erreursRefus.value = SANS_ERREUR
  }

  function fermerLien() {
    suivi.arreter()
    lienActivation.value = ''
    validation.value = null
  }

  async function valider(id, slug) {
    // #418 : un lien affiché est un SECRET que rien ne permet de réémettre
    // (ActivationTokenService::emettre n'est appelé qu'à la validation). Valider une
    // autre demande l'effaçait : refusé tant qu'il n'a pas été marqué transmis.
    if (!peutValider(id)) return false
    error.value = ''
    messageRefus.value = ''
    // #781 (R1) : un identifiant hors règle ne part pas ; ce qui ne va pas est dit sous le champ de CETTE demande.
    const defaut = defautDeLIdentifiant(slug)
    if (defaut) {
      erreursValidation.value = Object.freeze({ id, slug: defaut, general: '' })
      return false
    }
    erreursValidation.value = SANS_ERREUR_VALIDATION
    validationEnVol.value = true
    occuper(id)
    const tranchee = demandes.value.find((d) => d.id === id)
    try {
      const response = await schoolRequestsService.validate(id, slug)
      lienActivation.value = response.data?.activation_url || ''
      validation.value = validationDe(id, response?.data, tranchee)
      retirer(id)
      suivi.suivre()
      return true
    } catch (err) {
      // #781 (R2) : un 422 sur l'identifiant sous son champ ; tout autre échec dans l'alerte de la carte.
      const { parChamp, reste } = repartirErreurs(err?.fieldErrors, { slug: 'slug' })
      const slugFautif = parChamp.slug ?? ''
      erreursValidation.value = Object.freeze({
        id,
        slug: slugFautif,
        general: reste || (slugFautif ? '' : err?.userMessage || 'La validation a échoué.'),
      })
      return false
    } finally {
      validationEnVol.value = false
      liberer(id)
    }
  }

  /**
   * #780 (R1) : un motif qui ne tient pas la règle ne part PAS, et ce qui ne va pas est dit sous le champ. La vue le
   * prévient déjà (bouton inactif) : cette garde tient même si un écran l'oublie. Le motif part tel que saisi : le
   * serveur l'élague lui-même.
   */
  async function refuser(id, motif) {
    if (!peutRefuser(id)) return false
    messageRefus.value = ''
    const defaut = defautDuMotif(motif)
    if (defaut) {
      erreursRefus.value = Object.freeze({ motif: defaut, general: '' })
      return false
    }
    occuper(id)
    erreursRefus.value = SANS_ERREUR
    const nom = demandes.value.find((d) => d.id === id)?.nom_ecole
    try {
      await schoolRequestsService.refuse(id, motif)
      retirer(id)
      messageRefus.value = nom ? `Demande de « ${nom} » refusée.` : 'Demande refusée.'
      return true
    } catch (err) {
      const { parChamp, reste } = repartirErreurs(err?.fieldErrors, { motif_refus: 'motif' })
      const motifFautif = parChamp.motif ?? ''
      erreursRefus.value = Object.freeze({
        motif: motifFautif,
        general: reste || (motifFautif ? '' : err?.userMessage || 'Le refus a échoué.'),
      })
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
    erreursRefus,
    messageRefus,
    estOccupee,
    peutValider,
    peutRefuser,
    motifRetenue,
    lienActivation,
    validation,
    erreursValidation,
    suiviEpuise: suivi.suiviEpuise,
    alerteDuSuivi: suivi.alerteDuSuivi,
    actualiserLEnvoi: suivi.actualiser,
    load,
    valider,
    refuser,
    effacerErreurRefus,
    fermerLien,
  }
}

/**
 * #781 (D1) : la validation telle que l'encadré la dit, lue sur les champs structurés de la réponse (lms#1620,
 * lms#1882), jamais sur son message. Le demandeur vient de la demande tranchée : c'est à lui que le lien revient.
 */
function validationDe(id, data, demande) {
  const envoi = data?.activation_envoi
  return {
    id,
    ecole: data?.institution?.name || demande?.nom_ecole || '',
    adresse: data?.activation_envoyee_a || null,
    envoi: { etat: envoi?.etat ?? null, le: envoi?.le ?? null },
    demandeur: { nom: demande?.nom_demandeur ?? '', email: demande?.email_demandeur ?? '' },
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

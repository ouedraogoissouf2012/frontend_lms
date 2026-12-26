import { nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toId } from '@/utils/toId'

/**
 * #869 (recette du 22/12) — les deux fenêtres de la page des enseignants :
 *   - « Ajouter un enseignant » (ENS01) : la création de compte, rôle Enseignant présélectionné. Après la création,
 *     la liste est relue et le compte créé mis en évidence (apparié par adresse e-mail, comme la page des
 *     utilisateurs) ; « Affecter des matières et des classes » (ENS03) fait céder la fenêtre à celle des affectations ;
 *   - « Gérer les affectations » (ENS05, ENS06), depuis une carte ou la fiche.
 * Une fenêtre fermée rend le focus à l'élément qui l'a ouverte, s'il est encore dans la page.
 *
 * `?affecter=<id>` : la page des utilisateurs y envoie l'enseignant qu'elle vient de créer (ENS03) ; la fenêtre
 * s'ouvre dès que la liste le porte, et le paramètre est retiré (un rechargement ne la rouvre pas).
 *
 * @param {{ enseignants: import('vue').Ref<Array<object>>, recharger: () => Promise<unknown>, fermerFiche: () => void }} options
 */
export function useGestionDesEnseignants({ enseignants, recharger, fermerFiche }) {
  const route = useRoute()
  const router = useRouter()
  const ajoutOuvert = ref(false)
  const enAffectation = ref(null)
  const courrielEnEvidence = ref('')
  let declencheur = null

  const retenir = () => { if (!declencheur && typeof document !== 'undefined') declencheur = document.activeElement }
  async function rendreLeFocus() {
    const cible = declencheur
    declencheur = null
    await nextTick()
    if (cible?.isConnected) cible.focus()
  }

  function ouvrirAjout() {
    retenir()
    ajoutOuvert.value = true
  }

  function fermerAjout() {
    ajoutOuvert.value = false
    rendreLeFocus()
  }

  async function apresCreation(compte) {
    courrielEnEvidence.value = String(compte?.email ?? '').trim().toLowerCase()
    await recharger()
  }

  /** La ligne de la liste pour un compte, sinon le compte lui-même (même espace d'id, local) : aucune affectation. */
  const ligneDe = (compte) => enseignants.value.find((e) => toId(e.id) === toId(compte?.id))
    ?? { id: compte?.id, nom: compte?.name ?? compte?.nom ?? '', email: compte?.email ?? '', matieres: [] }

  function affecterLeCompte(compte) {
    ajoutOuvert.value = false
    enAffectation.value = ligneDe(compte)
  }

  function ouvrirAffectations(enseignant) {
    retenir()
    fermerFiche()
    enAffectation.value = enseignant
  }

  function fermerAffectations() {
    enAffectation.value = null
    rendreLeFocus()
  }

  watch([() => route.query.affecter, enseignants], ([id, liste]) => {
    const cible = id ? (liste ?? []).find((e) => toId(e.id) === toId(id)) : null
    if (!cible) return
    enAffectation.value = cible
    const { affecter: _retire, ...reste } = route.query
    router.replace({ query: reste })
  }, { immediate: true })

  return {
    ajoutOuvert, enAffectation, courrielEnEvidence, ouvrirAjout, fermerAjout, apresCreation, affecterLeCompte,
    ouvrirAffectations, fermerAffectations,
  }
}

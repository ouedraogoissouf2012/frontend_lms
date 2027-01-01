import { computed, ref, unref } from 'vue'
import { lireFicheDeClasse } from '@/services/ficheDeClasse'
import { displayMessage } from '@/services/displayMessage'
import { estPannePassagere } from '@/utils/pannePassagere'
import { heureDeLEcole, jourDansLeFuseau } from '@/utils/ficheDeClasseTemps'
import { manquesDeLaFiche, seanceALaUne, semaineDeLaPeriode, semainesAAfficher } from '@/utils/ficheDeClasseSemaines'

/**
 * #913 (F3) : la fiche d'une classe (lms_backend#1975), vue de l'apprenant.
 *
 * - `idRef` : l'identifiant de l'ESPACE SOURCE de l'école, celui de la route et de `GET /lms/eleve/classes`.
 * - Le jour de l'école (`aujourdhui`) est lu dans SON fuseau, au chargement : il range les semaines (terminée, en
 *   cours, à venir) comme le serveur range les éléments.
 * - Le message d'erreur est celui du motif serveur (`not_in_class`, `class_out_of_scope`…), jamais le texte du
 *   serveur ; « Réessayer » seulement sur une panne passagère.
 */
export function useFicheDeClasse(idRef) {
  const fiche = ref(null)
  const chargement = ref(false)
  const erreur = ref(null)
  const peutReessayer = ref(false)
  const lueA = ref(new Date())
  const filtre = ref('tout')
  // #913 (F5a) : la portée de l'enseignant de la classe, « Mes séances » par défaut (maquette validée le 25/12).
  const portee = ref('miennes')

  const aujourdhui = computed(() => (fiche.value ? jourDansLeFuseau(lueA.value, fiche.value.fuseau) : null))
  const heureAffichee = computed(() => (fiche.value ? heureDeLEcole(fiche.value.fuseau, lueA.value) : ''))
  const semaines = computed(() => (fiche.value ? semainesAAfficher(fiche.value.semaines, aujourdhui.value) : []))
  const manques = computed(() => (fiche.value?.lecteur === 'apprenant' ? manquesDeLaFiche(fiche.value.semaines) : []))
  const aLaUne = computed(() => (fiche.value ? seanceALaUne(fiche.value.semaines) : null))
  const rangDeLaSemaine = computed(() => semaineDeLaPeriode(fiche.value?.periode?.sous_periode, aujourdhui.value))

  async function charger() {
    chargement.value = true
    erreur.value = null
    peutReessayer.value = false
    try {
      fiche.value = await lireFicheDeClasse(unref(idRef))
      lueA.value = new Date()
    } catch (err) {
      fiche.value = null
      erreur.value = displayMessage(err, 'La fiche de la classe n’a pas pu être chargée.')
      peutReessayer.value = estPannePassagere(err)
    } finally {
      chargement.value = false
    }
  }

  return { fiche, chargement, erreur, peutReessayer, filtre, portee, aujourdhui, heureAffichee, semaines, manques, aLaUne, rangDeLaSemaine, charger }
}

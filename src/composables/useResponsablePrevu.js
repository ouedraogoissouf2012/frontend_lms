/**
 * SEA01 (#871-b, recette du 22/12) : « Enseignant responsable » dans le formulaire Nouvelle séance, proposé à partir
 * de la classe et de la matière, AVANT la création.
 *
 * L'écran dit la règle du serveur, il ne la décide pas (`ResponsableDeSeance::pourLaCreation`, lms#1908) :
 * - un enseignant anime la séance qu'il crée ;
 * - la gestion programme pour le formateur désigné au couple classe + matière (`classe_matiere`). Ce formateur est lu
 *   dans la fiche LOCALE de la classe (`matieres_disponibles[].enseignants`, LocalClasseDetailsReader::programme),
 *   une seule fois par classe ;
 * - sinon aucun : la séance reste à la gestion.
 * Une lecture refusée ne fabrique personne : le serveur retiendra le responsable à la création. Choisir un autre
 * responsable attend le serveur (lms_backend#1941, point 3).
 *
 * #871-c (SEA06) : la classe d'abord. Sa fiche est lue dès qu'elle est choisie ; « Sans classe » n'est dit que s'il
 * est CHOISI (`SANS_CLASSE`) : une classe encore à choisir appelle la consigne.
 *
 * @param {{ matiereId: ?number, classeId: ?(number|string) }} form le formulaire réactif de `useSeanceCreate`
 * @returns {{ texte: import('vue').ComputedRef<string> }}
 */
import { computed, reactive, watch } from 'vue'
import lmsService from '@/services/lms'
import { useAuthStore } from '@/stores/auth'
import { hasRole, ROLES } from '@/constants/roles'
import { SANS_CLASSE } from '@/utils/seanceForm'

export const TEXTES_RESPONSABLE = Object.freeze({
  vous: 'Vous : la séance que vous créez est la vôtre.',
  consigne: 'Choisissez la classe et la matière.',
  sansClasse: 'Sans classe, aucun enseignant n’est désigné : la séance restera à la gestion.',
  lecture: 'Recherche de l’enseignant désigné…',
  aucun: 'Aucun enseignant désigné pour cette matière dans cette classe : la séance restera à la gestion.',
  illisible: 'L’enseignant désigné n’a pas pu être lu ; il sera retenu à la création.',
})

/**
 * Le formateur désigné de chaque matière du programme : id de matière → nom.
 * @param {*} matieres `matieres_disponibles` de la fiche locale
 * @returns {Map<number, string>}
 */
function formateursDuProgramme(matieres) {
  const programme = new Map()
  for (const matiere of Array.isArray(matieres) ? matieres : []) {
    const enseignants = Array.isArray(matiere?.enseignants) ? matiere.enseignants : []
    const nom = enseignants.find((e) => typeof e?.nom === 'string' && e.nom.trim() !== '')?.nom
    if (nom) programme.set(matiere.id, nom)
  }
  return programme
}

export function useResponsablePrevu(form) {
  const auth = useAuthStore()
  const estEnseignant = computed(() => hasRole(auth.user, ROLES.ENSEIGNANT))
  // classeId → { etat: 'lecture' } | { etat: 'lu', programme: Map } | { etat: 'illisible' }. Une réponse tardive
  // remplit la fiche de SA classe : l'écran lit toujours celle de la classe choisie.
  const fiches = reactive(new Map())

  async function lireLaFiche(classeId) {
    if (fiches.has(classeId)) return
    fiches.set(classeId, { etat: 'lecture' })
    try {
      const reponse = await lmsService.getClasseDetailsLocal(classeId)
      if (reponse?.success !== true) throw new Error('fiche de classe sans succès')
      fiches.set(classeId, { etat: 'lu', programme: formateursDuProgramme(reponse.data?.matieres_disponibles) })
    } catch {
      fiches.set(classeId, { etat: 'illisible' })
    }
  }

  watch(
    () => (estEnseignant.value || !Number.isInteger(form.classeId) ? null : form.classeId),
    (classeId) => { if (classeId !== null) lireLaFiche(classeId) },
    { immediate: true },
  )

  const texte = computed(() => {
    if (estEnseignant.value) return TEXTES_RESPONSABLE.vous
    if (form.classeId === SANS_CLASSE) return TEXTES_RESPONSABLE.sansClasse
    if (form.classeId == null || form.matiereId == null) return TEXTES_RESPONSABLE.consigne
    const fiche = fiches.get(form.classeId)
    if (fiche?.etat === 'illisible') return TEXTES_RESPONSABLE.illisible
    if (fiche?.etat !== 'lu') return TEXTES_RESPONSABLE.lecture
    return fiche.programme.get(form.matiereId) ?? TEXTES_RESPONSABLE.aucun
  })

  return { texte }
}

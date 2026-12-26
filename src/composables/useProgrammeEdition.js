import { onMounted, ref } from 'vue'
import { lmsTeachersService } from '@/services/lmsTeachers'
import { localCatalogueService } from '@/services/localCatalogue'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { toId } from '@/utils/toId'

/**
 * Les actions sur UNE ligne du programme d'une classe (#660 ; #870, recette du 22/12, ENS10 et ENS11 ; #944) : changer
 * son enseignant, fixer son coefficient dans la classe, ou la retirer de la classe. La fenêtre de la ligne fait la
 * confirmation : l'ancien et le nouveau nom pour un changement d'enseignant, l'ancien et le nouveau coefficient, les
 * effets pour un retrait.
 *
 *   - `PATCH /classes/{c}/matieres/{m}` : le nouvel enseignant (« Sans enseignant » : nul). Le coefficient PROPRE à la
 *     classe, que la liste ne montre plus (ENS12), part tel que la ligne le porte (`coefficient_classe`) : le
 *     changement d'enseignant ne l'efface pas.
 *   - #944 : `PATCH /classes/{c}/matieres/{m}` avec `coefficient` SEUL (nul : celui de la matière s'applique de
 *     nouveau) ; l'enseignant n'est pas envoyé, il ne change pas.
 *   - `DELETE` : refusé en 409 `subject_in_use_in_class` tant qu'une leçon, une séance, une évaluation, un quiz ou une
 *     discussion de la classe emploie la matière (le message du catalogue le dit) : rien n'est effacé.
 *
 * Les refus : 404 sans motif : introuvable ; sans réponse ou en 5xx : INCERTAIN, dit, et la fiche est relue ; tout
 * autre refus (422, 409, 429) : le message du catalogue, ou celui du champ.
 *
 * @param {{ classeId: () => number, onFait: () => void, onIncertaine: () => void }} options
 */
export function useProgrammeEdition({ classeId, onFait, onIncertaine }) {
  const enseignants = ref([])
  const erreur = ref('')
  const annonce = ref('')
  const occupe = ref(false)

  async function chargerEnseignants() {
    try {
      const liste = await lmsTeachersService.getEnseignants()
      enseignants.value = (Array.isArray(liste) ? liste : []).map((e) => ({ id: toId(e.id), nom: e.nom || e.name }))
    } catch (err) {
      erreur.value = err?.userMessage || ERROR_MESSAGES.unknown
    }
  }

  /** Range un refus du serveur ; rend true si l'écriture est peut-être faite. */
  function ranger(err) {
    const parChamp = err?.fieldErrors
    if (parChamp) {
      erreur.value = Object.values(parChamp).flat().filter((t) => typeof t === 'string').join(' ') || ERROR_MESSAGES.validation
      return false
    }
    const status = err?.response?.status
    if (status === 404 && !err?.response?.data?.reason) {
      erreur.value = ERROR_MESSAGES.programmeIntrouvable
      return false
    }
    const message = err?.userMessage || ERROR_MESSAGES.unknown
    if (status == null || status >= 500) {
      erreur.value = `${message} ${ERROR_MESSAGES.programmeModificationIncertaine}`
      return true
    }
    erreur.value = message
    return false
  }

  async function ecrire(operation) {
    if (occupe.value) return false
    erreur.value = ''
    annonce.value = ''
    occupe.value = true
    try {
      annonce.value = await operation()
      onFait()
      return true
    } catch (err) {
      if (ranger(err)) onIncertaine()
      return false
    } finally {
      occupe.value = false
    }
  }

  /** ENS10 : l'enseignant de la ligne devient `enseignantId` (nul : sans enseignant) ; son coefficient de classe reste. */
  function changerEnseignant(ligne, enseignantId) {
    const id = toId(enseignantId)
    return ecrire(async () => {
      await localCatalogueService.modifierLigneProgramme(classeId(), Number(ligne.id), {
        enseignantId: id ? Number(id) : null,
        coefficient: ligne.coefficient_classe ?? null,
      })
      const nom = id ? enseignants.value.find((e) => e.id === id)?.nom : null
      return nom ? `« ${ligne.nom} » : désormais assurée par ${nom}.` : `« ${ligne.nom} » : désormais sans enseignant.`
    })
  }

  /** #944 : le coefficient de la ligne DANS la classe devient `coefficient` (nul : celui de la matière). */
  function poserCoefficient(ligne, coefficient) {
    return ecrire(async () => {
      await localCatalogueService.poserCoefficientDeClasse(classeId(), Number(ligne.id), coefficient)
      return coefficient === null
        ? `« ${ligne.nom} » : le coefficient de la matière s’applique de nouveau dans cette classe.`
        : `« ${ligne.nom} » : coefficient ${coefficient} dans cette classe.`
    })
  }

  /** ENS11 : retirer la ligne de la classe ; la matière reste dans l'école. */
  function retirer(ligne) {
    return ecrire(async () => {
      await localCatalogueService.retirerDuProgramme(classeId(), Number(ligne.id))
      return `« ${ligne.nom} » est retirée du programme de la classe.`
    })
  }

  function effacer() {
    erreur.value = ''
    annonce.value = ''
  }

  onMounted(chargerEnseignants)

  return { enseignants, erreur, annonce, occupe, changerEnseignant, poserCoefficient, retirer, effacer }
}

/**
 * Création d'une séance LOCALE (école créée depuis le LMS) : un seul composable pour les trois écrans
 * de séances (enseignant, coordinateur, gestion). ARRÊT 1 validé par la superviseure :
 *
 * - offerte SEULEMENT si le catalogue de `/proxy/matieres` porte des cartes `source: 'lms_local'`
 *   (D3, D172). Dans une école KLASSCI, les ids sont ceux de KLASSCI : le serveur refuserait la
 *   classe, et les séances viennent de KLASSCI ;
 * - le couple matière/classe vient de la MÊME carte (ids locaux) ;
 * - #871-c (SEA06) : la classe d'abord. Elle se choisit parmi les classes de toutes les cartes, et ne laisse que
 *   les matières de son programme ; « Sans classe » est un choix explicite (`SANS_CLASSE`), rien n'est choisi
 *   d'office ;
 * - `date_seance` est le DÉBUT, en ISO 8601 avec décalage (D4). Aucune fin : elle est estimée par
 *   le serveur, et l'écran le dit (lot « lecture honnête ») ;
 * - `matiere_id` est l'id local de la MÊME carte que la classe (contrat S-matière fixé ; à déployer
 *   APRÈS B-source et S-matière côté back) ;
 * - pas de double création : un envoi à la fois ;
 * - D0 : aucun texte du serveur n'est affiché, même sur un 422 (nos messages par champ) ;
 * - #913 : la case « Séance facultative » ; jamais touchée (`null`), elle ne dit rien (`chargeFacultative`) ;
 * - #871 (lms_backend#1941, point 3) : la gestion choisit le responsable parmi les éligibles du couple
 *   (`useResponsableChoisi`) ; un enseignant reste celui de la séance qu'il crée.
 *
 * @param {{ matieres?: import('vue').Ref<Array|null> }} [options] le catalogue déjà chargé par
 *   l'écran ; sans lui, `chargerCatalogue` le lit (même source que l'écran enseignant).
 */
import { ref, reactive, computed, watch } from 'vue'
import { lmsSeancesService } from '@/services/lmsSeances'
import { fetchTeacherMatieres } from '@/services/teacherReferentials'
import { isoAvecDecalage } from '@/utils/dateLocale'
import {
  MESSAGES_SEANCE, SANS_CLASSE, chargeDuCreneau, chargeFacultative, erreursTitreEtDebut, lireRefusSeance,
  purgerCachesSeances,
} from '@/utils/seanceForm'
import { usePeutForcerUnConflit } from '@/composables/usePeutForcerUnConflit'
import { useResponsableChoisi } from '@/composables/useResponsableChoisi'

export function useSeanceCreate({ matieres: fournies = null } = {}) {
  const catalogue = ref([])
  const liste = computed(() => {
    const source = fournies?.value ?? catalogue.value
    return Array.isArray(source) ? source : []
  })
  const matieresLocales = computed(() => liste.value.filter((m) => m?.source === 'lms_local'))
  const disponible = computed(() => matieresLocales.value.length > 0)

  const form = reactive({ matiereId: null, classeId: null, titre: '', debut: '', fin: '', type: '', facultative: null })
  // #871-c : les classes de toutes les cartes, chacune une fois, rangées par nom.
  const classesDisponibles = computed(() => classesDesCartes(matieresLocales.value))
  // Une classe choisie ne laisse que les matières de son programme ; « Sans classe », ou rien encore, les laisse toutes.
  const matieresProposees = computed(() => (Number.isInteger(form.classeId)
    ? matieresLocales.value.filter((m) => classesDe(m).some((c) => c.id === form.classeId))
    : matieresLocales.value))
  // Lue parmi les matières proposées : un couple d'une autre carte n'a pas de matière choisie, et ne part pas.
  const matiereChoisie = computed(() => matieresProposees.value.find((m) => m.id === form.matiereId) ?? null)

  // #871 : le couple de la MÊME carte ; « Sans classe » est un choix, une classe encore à choisir ne l'est pas.
  const responsable = useResponsableChoisi(() => ({
    classeId: Number.isInteger(form.classeId) ? form.classeId : null,
    sansClasse: form.classeId === SANS_CLASSE,
    matiereId: matiereChoisie.value?.id ?? null,
  }))

  // Changer de classe : une matière qui n'est pas à son programme est retirée.
  watch(() => form.classeId, () => {
    if (form.matiereId !== null && matiereChoisie.value === null) form.matiereId = null
  })

  const erreurs = ref({})
  const erreur = ref(null)
  const canRetry = ref(false)
  const envoi = ref(false)
  // #675 : les séances qui gênent le créneau (409), et le droit de passer outre (la gestion seule).
  const conflits = ref([])
  const peutForcer = usePeutForcerUnConflit()

  /** Lit le catalogue quand l'écran ne le fournit pas. Un échec laisse l'action indisponible. */
  async function chargerCatalogue() {
    if (fournies) return
    try {
      catalogue.value = await fetchTeacherMatieres()
    } catch {
      catalogue.value = []
    }
  }

  function valider() {
    const e = erreursTitreEtDebut(form)
    if (form.classeId === null) e.classe = MESSAGES_SEANCE.classeAChoisir
    if (!matiereChoisie.value) e.matiere = MESSAGES_SEANCE.matiere
    erreurs.value = e
    return Object.keys(e).length === 0
  }

  function charge() {
    const matiere = matiereChoisie.value
    const c = { titre: form.titre.trim(), date_seance: isoAvecDecalage(form.debut), matiere_id: matiere.id, matiere_nom: matiere.nom, ...chargeDuCreneau(form), ...chargeFacultative(form) }
    const classe = form.classeId === SANS_CLASSE ? null : classesDe(matiere).find((x) => x.id === form.classeId)
    if (classe) Object.assign(c, { classe_id: classe.id, classe_nom: classe.nom })
    return Object.assign(c, responsable.charge())
  }

  function reinitialiser() {
    Object.assign(form, { matiereId: null, classeId: null, titre: '', debut: '', fin: '', type: '', facultative: null })
    erreurs.value = {}
    erreur.value = null
    canRetry.value = false
    conflits.value = []
    responsable.oublier()
  }

  function retenirRefus(err) {
    const refus = lireRefusSeance(err)
    erreurs.value = refus.erreurs
    erreur.value = refus.erreur
    conflits.value = refus.conflits
    if (refus.reason === 'class_out_of_scope') form.classeId = null
    // La matière n'est plus de l'établissement : elle est retirée ; la classe reste choisie (#871-c).
    if (refus.reason === 'subject_out_of_scope') form.matiereId = null
    if (refus.reason === 'responsable_non_eligible') responsable.relire()
    canRetry.value = refus.canRetry
  }

  /**
   * @param {boolean} [forcer] passer outre un conflit d'horaire (la gestion seule ; le serveur en juge)
   * @returns {Promise<Object|null>} la séance créée, ou null (refus, invalide, envoi en cours).
   */
  async function creer(forcer = false) {
    if (envoi.value) return null
    erreur.value = null
    canRetry.value = false
    conflits.value = []
    if (!valider()) return null
    envoi.value = true
    try {
      const seance = await lmsSeancesService.createSeance({ ...charge(), ...(forcer === true && { forcer_conflit: true }) })
      // La nouvelle séance doit paraître sur les trois écrans : leurs caches de séances sont purgés.
      purgerCachesSeances()
      reinitialiser()
      return seance
    } catch (err) {
      retenirRefus(err)
      return null
    } finally {
      envoi.value = false
    }
  }

  /** « Créer quand même » : la même charge, avec le forçage. */
  const creerQuandMeme = () => creer(true)

  return {
    disponible, matieresLocales, matieresProposees, classesDisponibles, form, erreurs, erreur, canRetry, envoi, conflits,
    peutForcer, responsable, chargerCatalogue, creer, creerQuandMeme, reinitialiser,
  }
}

/** Les classes d'une carte du catalogue, ou aucune. */
function classesDe(matiere) {
  return Array.isArray(matiere?.classes) ? matiere.classes : []
}

/**
 * #871-c : les classes de toutes les cartes, chacune une fois (par id), rangées par nom (« 5e B » avant « 6e A »).
 * @param {Array} cartes les matières locales
 * @returns {{ id: number, nom: string }[]}
 */
function classesDesCartes(cartes) {
  const parId = new Map()
  for (const classe of cartes.flatMap(classesDe)) {
    if (Number.isInteger(classe?.id) && !parId.has(classe.id)) parId.set(classe.id, classe)
  }
  return [...parId.values()].sort((a, b) => String(a.nom ?? '').localeCompare(String(b.nom ?? ''), 'fr', { numeric: true }) || a.id - b.id)
}

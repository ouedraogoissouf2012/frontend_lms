/**
 * #871 (lms_backend#1941, point 3) — « Enseignant responsable » d'une séance locale. Décision du user du 01/01/2027 :
 * - la gestion (coordinateur, admin) le CHOISIT, en création et en modification, parmi les éligibles du couple
 *   classe + matière que le serveur rend (`GET /lms/seances/responsables-eligibles`), ou « Aucun (la gestion) »
 *   (`null`, la séance reste à la gestion). À la création, le champ est prérempli par le responsable PROPOSÉ
 *   (`meta.responsable_propose_id`) ; à la modification, par l'ACTUEL (`enseignant` de la carte) ;
 * - un enseignant reste le responsable de la séance qu'il crée : aucun champ, aucune lecture, rien n'est envoyé.
 *
 * La liste est lue quand le couple est complet, et relue quand la classe ou la matière change ; une réponse tardive
 * remplit l'entrée de SON couple. Le choix n'est envoyé (`responsable_id`) que si la liste est connue : sinon le
 * serveur retient le proposé (création) ou garde l'actuel (modification). À la modification, il ne part que s'il
 * CHANGE : champ absent, le serveur garde l'actuel, même devenu non éligible — il est alors proposé tel quel,
 * « (actuel) ». Un 422 `responsable_non_eligible` fait relire la liste (`relire`).
 *
 * @param {() => { classeId: ?number, sansClasse: boolean, matiereId: ?number }} couple le couple du formulaire
 * @param {{ actuel?: () => ?{ id?: ?number, nom?: ?string } }} [options] la modification : le responsable actuel
 */
import { computed, reactive, ref, watch } from 'vue'
import { lmsSeancesService } from '@/services/lmsSeances'
import { useEstGestion } from '@/composables/useEstGestion'

/** L'option qui garde le responsable actuel, non éligible, tel quel (modification) : rien n'est envoyé. */
export const INCHANGE = 'inchange'
export const LIBELLE_AUCUN = 'Aucun (la gestion)'

export const TEXTES_RESPONSABLE = Object.freeze({
  consigne: 'Choisissez la classe et la matière.',
  sansClasse: 'Sans classe, aucun enseignant n’est désigné : la séance restera à la gestion.',
  lecture: 'Recherche des enseignants de la classe…',
  aucun: 'Aucun enseignant désigné pour cette matière dans cette classe : la séance restera à la gestion.',
  illisibleCreation: 'La liste des enseignants n’a pas pu être lue ; l’enseignant désigné sera retenu à la création.',
  illisibleModification: 'La liste des enseignants n’a pas pu être lue ; le responsable actuel est conservé.',
  gestion: 'Aucun enseignant : la séance restera à la gestion.',
  choisi: 'Un enseignant de cette classe pour cette matière.',
  actuel: 'Le responsable actuel est conservé.',
  enAttente: ' Son invitation est en attente d’activation.',
})
const texteDuPropose = (nom) => `Proposé : ${nom}, désigné pour cette matière dans cette classe.`
const libelleDe = (e) => (e.activation_en_attente === true ? `${e.nom} (invitation en attente)` : e.nom)
const estEligible = (e) => Number.isInteger(e?.id) && typeof e?.nom === 'string' && e.nom.trim() !== ''

export function useResponsableChoisi(couple, { actuel = null } = {}) {
  const modification = actuel !== null
  const offert = useEstGestion()
  // clé du couple → { etat: 'lecture' } | { etat: 'lu', eligibles, proposeId } | { etat: 'illisible' }
  const listes = reactive(new Map())

  const cle = computed(() => {
    const c = couple()
    return !c.sansClasse && Number.isInteger(c.classeId) && Number.isInteger(c.matiereId) ? `${c.classeId}:${c.matiereId}` : null
  })
  const etat = computed(() => {
    if (couple().sansClasse) return { etat: 'sansClasse', eligibles: [], proposeId: null }
    if (cle.value === null) return { etat: 'consigne' }
    return listes.get(cle.value) ?? { etat: 'lecture' }
  })
  const pret = computed(() => etat.value.etat === 'lu' || etat.value.etat === 'sansClasse')
  const actuelLu = computed(() => {
    const a = actuel?.()
    return Number.isInteger(a?.id) ? { id: a.id, nom: String(a.nom ?? '').trim() } : null
  })
  const actuelEligible = computed(() => actuelLu.value !== null && etat.value.eligibles?.some((e) => e.id === actuelLu.value.id))

  /** Le choix de départ du couple : le proposé (création) ; l'actuel, éligible ou gardé tel quel (modification). */
  const defaut = computed(() => {
    if (!pret.value) return null
    if (modification) return actuelLu.value === null ? null : (actuelEligible.value ? actuelLu.value.id : INCHANGE)
    const propose = etat.value.proposeId
    return etat.value.eligibles.some((e) => e.id === propose) ? propose : null
  })

  const options = computed(() => {
    if (!pret.value) return []
    const garde = modification && actuelLu.value !== null && !actuelEligible.value
      ? [{ valeur: INCHANGE, libelle: `${actuelLu.value.nom} (actuel)` }] : []
    const eligibles = etat.value.eligibles.map((e) => ({ valeur: e.id, libelle: libelleDe(e) }))
    return [...garde, ...eligibles, { valeur: null, libelle: LIBELLE_AUCUN }]
  })

  const choix = ref(null)
  // Le choix revient à celui de départ quand le couple change, ou quand sa liste arrive.
  watch(() => JSON.stringify([cle.value, etat.value.etat, defaut.value]), () => { choix.value = defaut.value }, { immediate: true })

  async function lire(k, c) {
    listes.set(k, { etat: 'lecture' })
    try {
      const { eligibles, proposeId } = await lmsSeancesService.getResponsablesEligibles({ classeId: c.classeId, matiereId: c.matiereId })
      listes.set(k, { etat: 'lu', eligibles: eligibles.filter(estEligible), proposeId })
    } catch {
      listes.set(k, { etat: 'illisible' })
    }
  }

  /** Lit la liste du couple courant si elle n'est ni lue ni en cours, pour la gestion seule. */
  function assurer() {
    const k = cle.value
    if (k !== null && !listes.has(k) && offert.value) lire(k, couple())
  }
  watch(cle, assurer, { immediate: true })

  const texte = computed(() => texteDe(etat.value, choix.value, { modification, actuelId: actuelLu.value?.id ?? null }))

  return reactive({
    offert,
    // Un choix à faire : la liste est connue et offre autre chose que « Aucun (la gestion) ».
    choisissable: computed(() => options.value.length > 1),
    options,
    choix,
    texte,
    /** La part `responsable_id` de la charge, ou rien. */
    charge() {
      if (!pret.value || !offert.value) return {}
      if (modification) return choix.value === INCHANGE || choix.value === defaut.value ? {} : { responsable_id: choix.value }
      return {} // SONDE #871 : la creation n envoie plus le responsable choisi
    },
    /** Après un 422 `responsable_non_eligible` : la liste du couple est relue. */
    relire() {
      if (cle.value !== null) listes.delete(cle.value)
      assurer()
    },
    /** Oublie les listes lues (un nouveau formulaire), puis lit celle du couple courant. */
    oublier() {
      listes.clear()
      assurer()
    },
  })
}

/**
 * Ce que dit le champ sous la liste : l'état de la lecture, puis le choix.
 * @param {{ etat: string, eligibles?: Array, proposeId?: ?number }} lu
 * @param {*} choix
 * @param {{ modification: boolean, actuelId: ?number }} contexte
 */
function texteDe(lu, choix, { modification, actuelId }) {
  const T = TEXTES_RESPONSABLE
  if (lu.etat === 'consigne') return T.consigne
  if (lu.etat === 'lecture') return T.lecture
  if (lu.etat === 'illisible') return modification ? T.illisibleModification : T.illisibleCreation
  if (lu.etat === 'sansClasse' && !modification) return T.sansClasse
  if (!modification && lu.eligibles.length === 0) return T.aucun
  if (choix === INCHANGE) return T.actuel
  if (choix === null) return T.gestion
  const choisi = lu.eligibles.find((e) => e.id === choix)
  if (!choisi) return ''
  let base = T.choisi
  if (!modification && choix === lu.proposeId) base = texteDuPropose(choisi.nom)
  if (modification && choix === actuelId) base = T.actuel
  return choisi.activation_en_attente === true ? `${base}${T.enAttente}` : base
}

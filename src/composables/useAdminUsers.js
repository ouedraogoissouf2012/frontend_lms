import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import klassciService from '@/services/klassci'
import { readCache, writeCache, invalidateEntity } from '@/services/cache'
import { logError } from '@/services/errorHandler'
import { fetchClassRosters } from '@/services/klassciRoster'
import { deriveInstitutionCounters } from '@/utils/classStats'
import { buildUserRows, ESPACES } from '@/utils/adminUsersRows'
import { buildUsersNotices, noticePeutReessayer } from '@/utils/usersNotices'
import { lmsTeachersService } from '@/services/lmsTeachers'
import { listAdministrationUsers, listComptesLocaux } from '@/services/adminUsers'
import { filtrerComptes } from '@/utils/filtrerComptes'
import { ROLES } from '@/constants/roles'
import { useAuthStore } from '@/stores/auth'

const PAGE_SIZE = 25

/** Aucune ressource mesurée — état initial et repli d'échec. */
const noCounts = () => ({ classes: null, enseignants: null, etudiants: null, classesOk: null, encadrement: null })

/**
 * Compteurs décrivant un jeu restauré depuis le cache.
 *
 * Ce qui est AFFICHÉ est, par définition, mesuré : annoncer « — » en montrant la
 * liste correspondante serait incohérent. Les entrées écrites avant l'introduction
 * de `counts` n'en portent pas — on les dérive donc du contenu restauré. Les
 * étudiants font exception : un tableau vide ne distingue pas « aucun » de
 * « jamais chargés », et `classesOk` reste `null` tant que la revalidation n'a
 * pas mesuré ce chargement (sinon on accuserait la liste d'être incomplète sans
 * rien en savoir).
 */
const countsFromCache = (cached) => cached.counts ?? {
  classes: cached.classes?.length ?? null,
  enseignants: cached.enseignants?.length ?? null,
  etudiants: cached.etudiants?.length ? cached.etudiants.length : null,
  classesOk: null,
  // #787 : l'encadrement n'est pas mis en cache ; il reste non mesuré jusqu'à la revalidation.
  encadrement: null,
}

/**
 * Couche données d'AdminUsers (#G1 ≤300) : agrège étudiants + enseignants KLASSCI
 * en une liste unifiée, gère filtres (rôle/classe/recherche), tri et pagination,
 * avec cache + rafraîchissement en arrière-plan. La vue ne fait plus que câbler.
 *
 * Sémantique d'échec : chaque ressource est MESURÉE séparément dans `counts`
 * (`null` = non mesuré, jamais un 0 fabriqué) ; les avertissements en sont DÉRIVÉS
 * (`notices`). Plus d'arbitrage « quel échec tue la page ? » : un échec total des
 * étudiants n'est qu'un échec partiel à zéro classe, les enseignants déjà obtenus
 * restent affichés. Remplace l'ancien `error`/`partialWarning` où une exception
 * faisait disparaître tout l'écran alors que les compteurs affichaient des valeurs.
 */
export function useAdminUsers() {
  // Données
  const etudiants = ref([])
  const enseignants = ref([])
  const classes = ref([])
  // Comptes LMS d'encadrement (coordinateurs, admins) : ils n'existent pas
  // cote KLASSCI, d'ou une source distincte des deux autres populations.
  const administration = ref([])
  const loading = ref(true)
  const loadingProgress = ref('')
  const counts = ref(noCounts())
  // Le listing nominatif est refusé à ce compte par KLASSCI (403). Distinct d'un
  // échec de chargement : il ne sert à rien de proposer « Réessayer ».
  const rosterForbidden = ref(false)
  // Dernière lecture des comptes d'administration en échec (signalée, jamais muette).
  const administrationEchec = ref(false)
  // #656 : école autonome. Ses id d'élèves et d'enseignants sont LOCAUX, et les comptes élèves de l'école (toutes
  // pages) apportent ceux qu'aucune classe n'inscrit. La capacité décide, en ce seul point, de l'espace d'id.
  const auth = useAuthStore()
  const espace = computed(() => (auth.peutInscrireLocalement === true ? ESPACES.LOCAL : ESPACES.KLASSCI))
  const elevesLocaux = ref([])
  // #788 : les comptes LMS (élèves, enseignants) de l'école autonome, pour le statut d'activation de leurs lignes.
  const comptesLocaux = ref([])
  const elevesLocauxEchec = ref(false)
  // #787 : la DERNIÈRE lecture a-t-elle rendu chaque source de la liste, en entier ? Faux avant toute lecture (cache).
  const listeComplete = ref(false)
  const selectedUser = ref(null)

  // Filtres / tri / pagination
  const searchQuery = ref('')
  const filterRole = ref('all')
  const filterClasse = ref('all')
  const filterStatut = ref('all')
  const currentPage = ref(1)
  const sortField = ref('name')
  const sortAsc = ref(true)

  watch([searchQuery, filterRole, filterClasse, filterStatut], () => { currentPage.value = 1 })

  /** Avertissements DÉRIVÉS de la mesure — aucun état d'erreur stocké. */
  const notices = computed(() => buildUsersNotices({
    counts: counts.value,
    hasClasses: classes.value.length > 0,
    hasEnseignants: enseignants.value.length > 0,
    rosterForbidden: rosterForbidden.value,
    administrationEchec: administrationEchec.value,
    elevesSansClasseEchec: elevesLocauxEchec.value,
  }))

  // Liste unifiée des TROIS populations. La forme des lignes vit dans
  // `utils/adminUsersRows` : ce composable orchestre le chargement, pas le
  // formatage (et le fichier reste sous la limite de 300 lignes).
  const allUsers = computed(() => buildUserRows({
    etudiants: etudiants.value,
    enseignants: enseignants.value,
    administration: administration.value,
    elevesLocaux: elevesLocaux.value,
    comptesLocaux: comptesLocaux.value,
    espace: espace.value,
  }))

  const totalUsers = computed(() => allUsers.value.length)
  // #787 : le Total est le NOMBRE DE LIGNES de la liste, sans filtre, seulement quand sa dernière lecture est complète ;
  // sinon `null` (« — »), jamais un nombre partiel qui passerait pour le total.
  const totalComptes = computed(() => (listeComplete.value ? allUsers.value.length - administration.value.length : null))

  // Filtrage et tri : fonction pure (utils/filtrerComptes), sur une COPIE de la liste mémoïsée.
  const filteredUsers = computed(() => filtrerComptes(allUsers.value, {
    role: filterRole.value, classe: filterClasse.value, statut: filterStatut.value,
    recherche: searchQuery.value, champTri: sortField.value, croissant: sortAsc.value,
  }))

  const totalPages = computed(() => Math.max(1, Math.ceil(filteredUsers.value.length / PAGE_SIZE)))
  const paginatedUsers = computed(() => {
    const start = (currentPage.value - 1) * PAGE_SIZE
    return filteredUsers.value.slice(start, start + PAGE_SIZE)
  })

  function sortBy(field) {
    if (sortField.value === field) sortAsc.value = !sortAsc.value
    else { sortField.value = field; sortAsc.value = true }
  }
  /** #787 : montre la page de la liste filtrée qui porte ce courriel (le compte que la page vient de créer). */
  function allerAuCourriel(courriel) {
    const i = filteredUsers.value.findIndex((u) => String(u.email ?? '').toLowerCase() === courriel)
    if (i >= 0) currentPage.value = Math.floor(i / PAGE_SIZE) + 1
  }
  const selectUser = (user) => { selectedUser.value = user }
  const closeModal = () => { selectedUser.value = null }

  /**
   * Résout une liste racine : le tableau chargé (fulfilled), ou `null` en échec
   * (tracé), pour que la ressource soit comptée NON MESURÉE. N'écrit PAS la ref :
   * l'application est différée en fin de fetchAll, sous garde de génération.
   */
  function resolveRoot(outcome, label) {
    if (outcome.status === 'fulfilled') {
      // Tableau nu OU enveloppe `{success, data}` : les deux formes coexistent.
      const v = outcome.value
      return Array.isArray(v) ? v : (Array.isArray(v?.data) ? v.data : [])
    }
    logError(outcome.reason, `[useAdminUsers] ${label}`)
    return null
  }

  // Jeton de génération : 2 chargements peuvent se chevaucher (revalidation +
  // Actualiser) ; seul le PLUS RÉCENT applique (un périmé écraserait le frais /
  // empoisonnerait le cache). `disposed` neutralise l'après-démontage.
  let loadGeneration = 0
  let disposed = false
  onUnmounted(() => { disposed = true })

  /** Récupère classes + enseignants (en parallèle) puis les étudiants. */
  async function fetchAll(onProgress) {
    const generation = ++loadGeneration

    const local = espace.value === ESPACES.LOCAL
    const [classesOutcome, enseignantsOutcome, administrationOutcome, elevesOutcome, comptesEnsOutcome] = await Promise.allSettled([
      klassciService.getClasses(),
      // `with_details` : seule cette variante porte les matières, donc les classes.
      lmsTeachersService.getEnseignants(true),
      // Base LMS, pas KLASSCI : c'est la seule source des coordinateurs et admins.
      listAdministrationUsers(),
      // École KLASSCI : ses élèves sont tous au roster, rien à lire ici.
      local ? listComptesLocaux({ role: ROLES.ETUDIANT }) : Promise.resolve([]),
      local ? listComptesLocaux({ role: ROLES.ENSEIGNANT }) : Promise.resolve([]),
    ])
    const loadedClasses = resolveRoot(classesOutcome, 'classes')
    const loadedEnseignants = resolveRoot(enseignantsOutcome, 'enseignants')
    const loadedAdministration = administrationOutcome.status === 'fulfilled'
      ? (administrationOutcome.value?.items ?? [])
      : (logError(administrationOutcome.reason, '[useAdminUsers] administration'), null)
    const loadedEleves = elevesOutcome.status === 'fulfilled'
      ? elevesOutcome.value
      : (logError(elevesOutcome.reason, '[useAdminUsers] élèves sans classe'), null)

    const classeList = loadedClasses ?? []
    const { collected, ok, forbidden } = await fetchClassRosters(classeList, onProgress)

    // Un chargement plus récent a démarré (ou on a démonté) pendant nos await :
    // ce résultat est périmé, on le jette — ni écrasement de frais, ni cache empoisonné.
    if (disposed || generation !== loadGeneration) return

    // Application ATOMIQUE (après la garde). Une ressource en échec (null) ne touche
    // pas sa liste : un endpoint en panne n'efface pas les données d'un autre.
    if (loadedClasses !== null) classes.value = loadedClasses
    if (loadedEnseignants !== null) enseignants.value = loadedEnseignants
    if (loadedAdministration !== null) administration.value = loadedAdministration
    administrationEchec.value = loadedAdministration === null
    // « Sans classe » ne se déduit que d'un roster COMPLET : sinon l'élève est peut-être inscrit dans une classe
    // non lue, et le dire sans classe serait faux. L'avertissement « liste incomplète » couvre alors son absence.
    const rosterComplet = loadedClasses !== null && ok === loadedClasses.length
    if (loadedEleves !== null) elevesLocaux.value = rosterComplet ? loadedEleves : []
    elevesLocauxEchec.value = loadedEleves === null
    // Un statut non lu reste « — » : un échec ici n'efface rien d'autre (#788).
    comptesLocaux.value = [...(loadedEleves ?? []), ...(comptesEnsOutcome.status === 'fulfilled' ? comptesEnsOutcome.value : [])]
    rosterForbidden.value = forbidden
    // Les classes et TOUTES leurs listes (sans refus), les enseignants, l'encadrement et les élèves sans classe.
    listeComplete.value = rosterComplet && !forbidden && loadedEnseignants !== null && loadedAdministration !== null
      && loadedEleves !== null

    // Roster nominatif : on n'applique le résultat frais que s'il fait AUTORITÉ —
    // au moins une classe chargée (ok>0), ou établissement RÉELLEMENT vide (classes
    // chargées à 0). Sinon (échec des classes, ou échec TOTAL des rosters) AVEC un
    // roster déjà affiché, on le conserve : une panne ne vide pas une liste saine.
    const genuinelyEmpty = loadedClasses?.length === 0
    const preserveCached = ok === 0 && !genuinelyEmpty && etudiants.value.length > 0
    if (!preserveCached) etudiants.value = collected

    // `nb_etudiants` = EFFECTIF INSCRIT (somme des places_occupees), indépendant du
    // listing nominatif (qui peut être en panne). On ne REMESURE une ressource que si
    // son fetch a réussi ; sinon on conserve la mesure précédente — jamais un « — »
    // par-dessus une liste qu'on continue d'afficher. Dérivation PARTAGÉE avec le
    // dashboard et l'écran Statistiques (mêmes effectifs partout).
    const derived = deriveInstitutionCounters({ classes: loadedClasses, enseignants: loadedEnseignants })
    counts.value = {
      classes: loadedClasses ? derived.nb_classes_actives : counts.value.classes,
      enseignants: loadedEnseignants ? derived.nb_enseignants : counts.value.enseignants,
      etudiants: loadedClasses ? derived.nb_etudiants : counts.value.etudiants,
      // classesOk décrit le roster AFFICHÉ : mesuré (ok) si on vient de l'appliquer,
      // sinon la mesure précédente (on montre le cache, pas une liste « incomplète »).
      classesOk: preserveCached ? counts.value.classesOk : ok,
      // #787 : l'encadrement (admins, coordinateurs) MESURÉ ; une lecture en échec garde la mesure précédente.
      encadrement: loadedAdministration !== null ? loadedAdministration.length : counts.value.encadrement,
    }

    writeCache('admin_users', {
      etudiants: etudiants.value, enseignants: enseignants.value,
      classes: classes.value, counts: counts.value,
    })
  }

  async function loadAllUsers(forceReload = false) {
    loading.value = true
    loadingProgress.value = ''
    if (forceReload) {
      // #237 : le force-reload re-fetche classes + enseignants (+ étudiants) ;
      // on invalide leurs clés sœurs pour que les vues admin/coordinateur/
      // enseignant ne servent plus une version périmée.
      invalidateEntity('classes')
      invalidateEntity('enseignants')
    }

    // Le cache sert dès qu'il porte QUELQUE CHOSE : l'exiger non vide en étudiants
    // le rendait inatteignable précisément quand leur endpoint est en panne.
    const cached = forceReload ? null : readCache('admin_users')
    if (cached && (cached.etudiants?.length || cached.enseignants?.length || cached.classes?.length)) {
      etudiants.value = cached.etudiants || []
      enseignants.value = cached.enseignants || []
      classes.value = cached.classes || []
      counts.value = countsFromCache(cached)
      loading.value = false
      // Revalidation d'arrière-plan : on garde l'affichage en cache et on trace.
      fetchAll().catch((err) => logError(err, '[useAdminUsers] revalidation'))
      return
    }

    loadingProgress.value = 'Chargement des données...'
    try {
      await fetchAll((p) => { loadingProgress.value = p })
    } catch (err) {
      // fetchAll absorbe déjà chaque échec de ressource : n'atterrit ici qu'un
      // imprévu, qui ne doit pas laisser l'écran en chargement perpétuel.
      logError(err, '[useAdminUsers] chargement')
      counts.value = noCounts()
    } finally {
      loading.value = false
      loadingProgress.value = ''
    }
  }

  onMounted(() => { loadAllUsers() })

  return {
    etudiants, enseignants, classes, loading, loadingProgress, counts, notices, rosterForbidden, selectedUser,
    peutReessayer: noticePeutReessayer,
    searchQuery, filterRole, filterClasse, filterStatut, currentPage, sortField, sortAsc,
    totalUsers, totalComptes, filteredUsers, totalPages, paginatedUsers,
    sortBy, selectUser, closeModal, loadAllUsers, allerAuCourriel,
  }
}

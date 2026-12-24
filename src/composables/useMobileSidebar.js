import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { auth } from '@/services/api'
import { isStudent, isTeacher, isSupradmin, hasRole, ROLES } from '@/constants/roles'
import { capaciteAccordee } from '@/composables/useNavigation'

/**
 * Couche logique du drawer mobile (#H12 ≤300) : détection mobile (resize, ferme
 * le drawer si on repasse en desktop), items de navigation selon le rôle
 * (secondaire + administration), chemin actif et déconnexion. La visibilité est
 * pilotée par la prop `isOpen` du parent ; la fermeture est relayée via `emit`.
 *
 * Comportement strictement identique à l'origine (parité vérifiée par
 * MobileSidebar.test.js : rendu ouvert/mobile, entrées enseignant, emit close).
 *
 * @param {{ isOpen: boolean }} props les props réactives du composant hôte
 * @param {(event: string, ...args: any[]) => void} emit l'emit du composant hôte
 */
export function useMobileSidebar(props, emit) {
  const route = useRoute()
  const router = useRouter()

  const isMobile = ref(window.innerWidth < 768)
  const user = computed(() => auth.getUser())
  const activePath = computed(() => route.path)

  // Ferme le drawer
  function close() {
    emit('close')
  }

  // Détecte le redimensionnement de la fenêtre
  const handleResize = () => {
    isMobile.value = window.innerWidth < 768
    if (!isMobile.value && props.isOpen) {
      close()
    }
  }

  onMounted(() => {
    window.addEventListener('resize', handleResize)
  })

  onUnmounted(() => {
    window.removeEventListener('resize', handleResize)
  })

  // #391 : même lecture que le menu (capaciteAccordee), jamais un mode. Ce tiroir a encore
  // sa propre liste d'entrées (dette notée dans la PR) ; la capacité, elle, a une source.
  const peutInscrire = () => capaciteAccordee('peutInscrireLocalement')
  const CODES_INSCRIPTION = { path: '/admin/enrolment-codes', icon: 'fa-key', label: "Classes et codes d'inscription", badge: null }
  // #605 : l'écran Sessions, seulement si l'établissement gère son propre catalogue (capacité serveur).
  const peutGererCatalogue = () => capaciteAccordee('peutGererCatalogueLocal')
  const SESSIONS = { path: '/admin/training-sessions', icon: 'fa-flag', label: 'Sessions', badge: null }
  // #688 : les heures des enseignants, pour la gestion, sous la même capacité que le menu de bureau.
  const HEURES_DES_ENSEIGNANTS = { path: '/admin/heures-enseignants', icon: 'fa-clock-o', label: 'Heures des enseignants', badge: null }
  // #678 : tout compte d'établissement ; le supradmin n'a pas d'école (sa liste est à part).
  const CALENDRIER = { path: '/calendrier', icon: 'fa-calendar-o', label: 'Calendrier de l’année', badge: null }
  // #676 : les emplois du temps, sous la même capacité.
  const EMPLOIS_DU_TEMPS = { path: '/admin/emplois-du-temps', icon: 'fa-table', label: 'Emplois du temps', badge: null }
  // #687 : la file des justificatifs d'absence, pour la gestion, sous la même capacité que le menu de bureau.
  const JUSTIFICATIFS = { path: '/admin/justificatifs', icon: 'fa-file-text-o', label: 'Justificatifs', badge: null }

  // Items de navigation selon le rôle
  const secondaryNavItems = computed(() => {
    const u = user.value

    // #678 : le calendrier de l'année, commun à l'élève, à l'enseignant et au coordinateur.
    const commonItems = [CALENDRIER]

    if (isStudent(u)) {
      return [
        ...commonItems,
        // #391 : seulement si l'établissement tient sa propre liste (capacité serveur).
        ...(peutInscrire() ? [{ path: '/student/rejoindre', icon: 'fa-sign-in', label: 'Rejoindre une classe', badge: null }] : []),
        // #335 : signer sa présence par le code de la séance, sous la même capacité que le menu de bureau.
        ...(peutInscrire() ? [{ path: '/student/emargement', icon: 'fa-check-circle', label: 'Signer ma présence', badge: null }] : []),
        // #687 : justifier ses absences, sous la même capacité que le menu de bureau.
        ...(peutInscrire() ? [{ path: '/student/absences', icon: 'fa-file-text-o', label: 'Mes absences', badge: null }] : []),
        // À ajouter: Mes Notes, Ma Progression, etc.
      ]
    } else if (isTeacher(u)) {
      // Items supplémentaires (pas dans BottomNavigation)
      return [
        ...commonItems,
        // #858 : le même nom qu'au menu de bureau (constants/navigation.js).
        { path: '/teacher/seances', icon: 'fa-video-camera', label: 'Mes séances', badge: null },
        // #688 : ses heures, sous la même capacité que le menu de bureau.
        ...(peutInscrire() ? [{ path: '/teacher/heures', icon: 'fa-clock-o', label: 'Mes heures', badge: null }] : []),
        // #673 : « Mes disponibilités », au tiroir comme au menu de bureau.
        { path: '/teacher/disponibilites', icon: 'fa-calendar-check-o', label: 'Mes disponibilités', badge: null },
        { path: '/forum', icon: 'fa-comments', label: 'Forum', badge: null },
        { path: '/attendance/seances', icon: 'fa-history', label: 'Historique', badge: null },
        { path: '/teacher/settings', icon: 'fa-cog', label: 'Paramètres', badge: null }
      ]
    } else if (hasRole(u, ROLES.COORDINATEUR)) {
      // Items supplémentaires (pas dans BottomNavigation)
      return [
        ...commonItems,
        { path: '/forum', icon: 'fa-comments', label: 'Forum', badge: null },
        { path: '/attendance/seances', icon: 'fa-history', label: 'Historique', badge: null },
        ...(peutGererCatalogue() ? [SESSIONS, EMPLOIS_DU_TEMPS] : []),
        ...(peutInscrire() ? [CODES_INSCRIPTION] : []),
        ...(peutInscrire() ? [HEURES_DES_ENSEIGNANTS] : []),
        ...(peutInscrire() ? [JUSTIFICATIFS] : []),
        { path: '/admin/settings', icon: 'fa-cog', label: 'Paramètres', badge: null }
      ]
    }

    // L'admin a ses raccourcis (calendrier compris) dans adminNavItems ; le supradmin n'a pas d'école.
    return []
  })

  const adminNavItems = computed(() => {
    const u = user.value
    // Supradmin PLATEFORME : gère les institutions (tenants), pas le contenu intra-école
    // (les écrans intra-école lui renvoient 403 : institution_id NULL). #659.
    if (isSupradmin(u)) {
      return [
        { path: '/admin/institutions', icon: 'fa-university', label: 'Institutions', badge: null },
        { path: '/admin/school-requests', icon: 'fa-inbox', label: 'Demandes', badge: null },
        { path: '/admin/audit-log', icon: 'fa-list-alt', label: 'Journal d’audit', badge: null },
      ]
    }
    // Admin d'ÉTABLISSEMENT (rôle LMS 'admin', inclut le 'superAdmin' d'école KLASSCI) :
    // raccourcis d'administration intra-école. Le coordinateur a les siens dans
    // secondaryNavItems ; on cible donc l'admin strict (hasRole ADMIN).
    if (hasRole(u, ROLES.ADMIN)) {
      return [
        { path: '/admin/classes', icon: 'fa-building', label: 'Classes', badge: null },
        { path: '/admin/matieres', icon: 'fa-book', label: 'Matières', badge: null },
        { path: '/admin/enseignants', icon: 'fa-user', label: 'Enseignants', badge: null },
        CALENDRIER,
        ...(peutGererCatalogue() ? [SESSIONS, EMPLOIS_DU_TEMPS] : []),
        ...(peutInscrire() ? [CODES_INSCRIPTION] : []),
        ...(peutInscrire() ? [HEURES_DES_ENSEIGNANTS] : []),
        ...(peutInscrire() ? [JUSTIFICATIFS] : []),
      ]
    }

    return []
  })

  // Déconnexion
  async function handleLogout() {
    try {
      await auth.logout()
      close()
      router.push('/login')
    } catch (error) {
      console.error('Erreur déconnexion:', error)
    }
  }

  return {
    isMobile,
    activePath,
    secondaryNavItems,
    adminNavItems,
    close,
    handleLogout
  }
}

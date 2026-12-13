import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { auth } from '@/services/api'
import { isStudent, isTeacher, isAdminScope } from '@/constants/roles'
import { filDAriane } from '@/router/filDAriane'
import { getInitials } from '@/utils/formatters'
import { useNotifications } from '@/composables/useNotifications'
import { toast } from '@/composables/useToast'
import { resolveNotificationTarget } from '@/utils/security/notificationTarget'

/**
 * Couche logique de Navbar (#H12 ≤300) : titre/fil d'Ariane dérivés de la route,
 * menus (utilisateur / notifications) avec fermeture au clic extérieur, URLs
 * profil/paramètres selon le rôle normalisé (#18) et déconnexion. La vue ne fait
 * plus que câbler ces valeurs à des sous-composants présentationnels.
 *
 * Parité : comportement strictement identique à l'origine. Seul changement interne
 * (sans effet observable) : le clic-extérieur du menu utilisateur teste désormais
 * `event.target.closest('.user-menu')` au lieu d'un template ref — équivalent,
 * car il n'existe qu'un seul `.user-menu` dans le DOM.
 */
const NEW_TAB_FEATURES = 'noopener,noreferrer'

export function useNavbar() {
  const route = useRoute()
  const router = useRouter()

  const showUserMenu = ref(false)
  const showNotifications = ref(false)

  // Notifications réelles depuis l'API
  const {
    notifications,
    unreadCount: notificationUnreadCount,
    markAsRead: markNotificationAsRead,
    markAllAsRead: markAllNotificationsAsRead,
    loadNotifications
    // Objet d'options — pas le booléen `false` d'origine, que la déstructuration
    // boxait en silence et qui laissait donc `autoCheck` à son défaut `true`.
    // La navbar consomme l'état PARTAGÉ ; le polling est porté par DashboardLayout.
  } = useNotifications({ autoCheck: false })

  // Initiales utilisateur. `getInitials` est polymorphe : il lit `name` comme
  // `{prenom, nom}`. L'ancien calcul ne connaissait que la seconde forme, que
  // `POST /auth/login` n'envoie pas (whitelist fermée #504) — il rendait donc
  // toujours le repli générique `U`. Voir useSidebar pour la mesure.
  const userInitials = computed(() => {
    const user = auth.getUser()
    if (!user) return 'U'

    const initiales = getInitials(user)

    return initiales === '?' ? 'U' : initiales
  })

  // URLs Profil/Paramètres selon le rôle (rôle normalisé, #18)
  const profileUrl = computed(() => {
    const user = auth.getUser()
    if (isStudent(user)) return '/student/settings'
    if (isTeacher(user)) return '/teacher/profile'
    if (isAdminScope(user)) return '/admin/profile'
    return '/dashboard'
  })

  const settingsUrl = computed(() => {
    const user = auth.getUser()
    if (isStudent(user)) return '/student/settings'
    if (isTeacher(user)) return '/teacher/settings'
    if (isAdminScope(user)) return '/admin/settings'
    return '/dashboard'
  })

  const unreadCount = computed(() => notificationUnreadCount.value)

  // #779 : le titre ET le fil d'Ariane viennent du titre de la route, jamais de l'adresse. Toute route à composant
  // porte un `meta.title` (verrouillé par tests/unit/filDAriane779.test.js) : aucun titre de repli à inventer.
  const pageTitle = computed(() => route.meta.title || '')
  const breadcrumbs = computed(() => filDAriane(route, router, auth.getUser()))

  const toggleUserMenu = () => {
    showUserMenu.value = !showUserMenu.value
    showNotifications.value = false
  }

  const toggleNotifications = () => {
    showNotifications.value = !showNotifications.value
    showUserMenu.value = false
  }

  // Clic sur une notification : marquée lue d'abord, puis la cible décidée par
  // resolveNotificationTarget (garde commune des liens + contrôle d'origine).
  // Un nouvel onglet ne reçoit jamais d'accès à cette fenêtre (noopener).
  const handleNotificationClick = async (notification, event) => {
    await markNotificationAsRead(notification.id)
    if (!notification.action_url) return

    const cible = resolveNotificationTarget(notification.action_url)
    if (cible.kind === 'none') {
      // Ni l'URL ni un journal : le message dit seulement que le lien ne mène nulle part.
      toast.info("Ce lien n'est pas disponible.")
      return
    }

    if (cible.kind === 'external') {
      window.open(cible.href, '_blank', NEW_TAB_FEATURES)
    } else if (event.ctrlKey || event.metaKey) {
      // Ctrl+Clic (Windows) ou Cmd+Clic (Mac) = nouvel onglet
      window.open(cible.href, '_blank', NEW_TAB_FEATURES)
    } else {
      router.push(cible.path)
      showNotifications.value = false
    }
  }

  const markAllAsRead = async () => {
    await markAllNotificationsAsRead()
  }

  const handleLogout = async () => {
    auth.logout()
    router.push('/login')
  }

  // Ferme les menus au clic à l'extérieur
  const handleClickOutside = (event) => {
    if (!event.target.closest('.user-menu')) {
      showUserMenu.value = false
    }
    if (!event.target.closest('.notifications-panel') &&
        !event.target.closest('.icon-btn')) {
      showNotifications.value = false
    }
  }

  onMounted(() => {
    document.addEventListener('click', handleClickOutside)
    loadNotifications()
  })

  onUnmounted(() => {
    document.removeEventListener('click', handleClickOutside)
  })

  return {
    pageTitle,
    breadcrumbs,
    userInitials,
    profileUrl,
    settingsUrl,
    showUserMenu,
    showNotifications,
    notifications,
    unreadCount,
    toggleUserMenu,
    toggleNotifications,
    handleNotificationClick,
    markAllAsRead,
    handleLogout
  }
}

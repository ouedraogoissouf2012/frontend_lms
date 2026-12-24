import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { auth } from '@/services/api'
import { isSupradmin, hasRole, ROLES } from '@/constants/roles'
import { partagerPourLeTelephone, useNavigation } from '@/composables/useNavigation'

/**
 * Couche logique du drawer mobile (#H12 ≤300) : détection mobile (resize, ferme
 * le drawer si on repasse en desktop), items de navigation (le menu unique moins
 * la barre du bas, #860), chemin actif et déconnexion. La visibilité est
 * pilotée par la prop `isOpen` du parent ; la fermeture est relayée via `emit`.
 *
 * Les entrées sont celles du menu de bureau, moins les icônes de la barre du bas
 * (barreDuBas860.test.js : barre ∪ tiroir = menu, sans doublon, par rôle et par volet).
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

  // #860 : le tiroir n'a plus sa propre liste. Il lit le menu UNIQUE (constants/navigation.js), déjà filtré par
  // rôle et par capacité (useNavigation), et porte tout ce qui n'est pas une icône de la barre du bas : le même
  // partage que BottomNavigation (partagerPourLeTelephone). Aucune page ne disparaît du téléphone, aucune n'est
  // répétée. L'admin d'établissement et le supradmin les lisent sous « Administration », les autres sous
  // « Navigation » (#659).
  const { sections } = useNavigation()
  const menu = computed(() => partagerPourLeTelephone(sections.value).menu
    .filter((item) => item.to)
    .map((item) => ({ path: item.to, icon: item.icon, label: item.label, badge: null })))
  const gereLEtablissement = computed(() => isSupradmin(user.value) || hasRole(user.value, ROLES.ADMIN))

  const secondaryNavItems = computed(() => (gereLEtablissement.value ? [] : menu.value))
  const adminNavItems = computed(() => (gereLEtablissement.value ? menu.value : []))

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

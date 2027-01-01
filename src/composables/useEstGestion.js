import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { hasRole, ROLES } from '@/constants/roles'

/**
 * La gestion de l'établissement : coordinateur ou admin d'école (`isManager()` côté serveur). Elle seule passe outre un
 * conflit d'horaire (#675) et choisit le responsable d'une séance (#871, lms_backend#1941) ; le serveur reste juge.
 *
 * Le store n'est lu qu'à la première lecture, pas à la création du formulaire.
 * @returns {import('vue').ComputedRef<boolean>}
 */
export function useEstGestion() {
  return computed(() => hasRole(useAuthStore().user, [ROLES.COORDINATEUR, ROLES.ADMIN]))
}

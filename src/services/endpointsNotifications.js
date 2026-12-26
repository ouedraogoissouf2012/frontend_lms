/**
 * Les chemins des NOTIFICATIONS : la cloche, et les préférences de notification d'un compte (front#914,
 * lms_backend#1936). Sortis de `endpoints.js` pour la garde de taille (≤300 lignes), mêmes clés et mêmes chemins
 * pour la cloche. `endpoints.js` les étale tels quels : les appelants écrivent `endpoints.notifications.*`, et la garde
 * de contrat (scripts/lint-api-contract.mjs) les lit par l'import de la carte.
 */
export const endpointsNotifications = {
  notifications: {
    list: '/notifications',
    unreadCount: '/notifications/unread-count',
    recent: '/notifications/recent',
    markAsRead: (id) => `/notifications/${id}/mark-as-read`,
    markAllAsRead: '/notifications/mark-all-as-read',
    delete: (id) => `/notifications/${id}`,
    deleteReadAll: '/notifications/read/all',
    // front#914 : les rappels de séance de L'APPELANT, enregistrés sur le serveur (GET, PUT).
    mesPreferences: '/lms/notifications/mes-preferences',
    // lms_backend#1936 : le lien signé du courriel, sans connexion (POST coupe, DELETE réactive). La signature et
    // l'échéance voyagent en requête, telles que le lien les porte.
    desabonnementDesRappels: (compte) => `/rappels/desabonnement/${compte}`,
  },
}

<template>
  <DashboardLayout>
    <div class="settings-container">
      <!-- Header -->
      <div class="page-header">
        <div>
          <h1 class="page-title">Paramètres</h1>
          <p class="page-subtitle">Gérez vos préférences et informations personnelles</p>
        </div>
      </div>

      <!-- Settings Sections -->
      <div class="settings-content">
        <SettingsPersonalInfo :user="user" :get-role-label="getRoleLabel" />

        <!-- #674 : le nom affiché et le téléphone, modifiables (PATCH /auth/me). -->
        <MonProfilForm />

        <SettingsDisplaySection />

        <SettingsNotifications
          v-model:email-notifications="emailNotifications"
          v-model:system-alerts="systemAlerts"
          :avec-rappels="hasRole(user, ROLES.COORDINATEUR)"
          @save="savePreferences"
        />

        <!-- lms_backend#1936 (R4) : les rappels de séance et le fuseau horaire de l'école, lus sur le serveur.
             L'administration les règle, le coordinateur les consulte (constants/rappelsDeLEcole.js). -->
        <SettingsRappelsDeLEcole v-if="voitLesReglagesDeLEcole(user)" :peut-regler="regleLesReglagesDeLEcole(user)" />

        <!-- #899 : le coordinateur et l'admin retirent leur consentement visio ici, comme l'apprenant et l'enseignant.
             Pas le supradmin : sans établissement, il n'entre dans aucune visio (règle unique, consentementVisio.js). -->
        <VisioConsentSettings v-if="aUnEcranDeConsentement(user)" />

        <SettingsSecurityCard @open-password="showPasswordModal = true" />

        <SettingsPermissions
          v-if="user?.permissions && user.permissions.length > 0"
          :permissions="user.permissions"
        />

        <SettingsSession @logout="logout" />
      </div>

      <!-- #674 : changer son mot de passe (PUT /auth/me/password), modale partagée par les trois espaces. -->
      <MonMotDePasseModal v-model:show="showPasswordModal" />
    </div>
  </DashboardLayout>
</template>

<script setup>
/**
 * Paramètres (admin). Orchestrateur (#H3 ≤300) : la donnée et la logique vivent
 * dans useAdminSettings ; l'UI est composée de SettingsPersonalInfo,
 * SettingsDisplaySection, SettingsNotifications, SettingsSecurityCard,
 * SettingsPermissions, SettingsSession, MonProfilForm et MonMotDePasseModal (#674),
 * VisioConsentSettings (#899) pour les rôles qui ont cet écran, et SettingsRappelsDeLEcole (lms_backend#1936) pour
 * la gestion d'une école. La vue ne fait que câbler ces éléments.
 */
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import SettingsPersonalInfo from '@/components/admin/SettingsPersonalInfo.vue'
import SettingsDisplaySection from '@/components/admin/SettingsDisplaySection.vue'
import SettingsNotifications from '@/components/admin/SettingsNotifications.vue'
import SettingsRappelsDeLEcole from '@/components/admin/SettingsRappelsDeLEcole.vue'
import SettingsSecurityCard from '@/components/admin/SettingsSecurityCard.vue'
import SettingsPermissions from '@/components/admin/SettingsPermissions.vue'
import SettingsSession from '@/components/admin/SettingsSession.vue'
import MonMotDePasseModal from '@/components/compte/MonMotDePasseModal.vue'
import MonProfilForm from '@/components/compte/MonProfilForm.vue'
import VisioConsentSettings from '@/components/visio/VisioConsentSettings.vue'
import { useAdminSettings } from '@/composables/useAdminSettings'
import { aUnEcranDeConsentement } from '@/utils/consentementVisio'
import { hasRole, ROLES } from '@/constants/roles'
import { regleLesReglagesDeLEcole, voitLesReglagesDeLEcole } from '@/constants/rappelsDeLEcole'

const {
  user,
  emailNotifications,
  systemAlerts,
  showPasswordModal,
  getRoleLabel,
  savePreferences,
  logout,
} = useAdminSettings()
</script>

<style scoped>
/* #778 : aucune largeur maximale — un formulaire occupe toute la largeur de la page. */
.settings-container {
  padding: 0;
}

.page-header {
  margin-bottom: 2rem;
}

.page-title {
  font-size: 1.875rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 0.5rem 0;
}

.page-subtitle {
  color: var(--text-secondary);
  font-size: 1rem;
}

.settings-content {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}
</style>

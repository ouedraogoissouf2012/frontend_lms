<template>
  <DashboardLayout>
    <div class="admin-users-container">
      <!-- Header Section -->
      <div class="header-section">
        <div class="header-content">
          <h1 class="page-title">Gestion des Utilisateurs</h1>
          <p class="page-subtitle">Enseignants, étudiants et autres utilisateurs de l'institution</p>
        </div>
        <!-- #787 : pas `.header-actions`, que la règle mobile globale (mobile/_navigation.css) empile et étire à 100 %. -->
        <div class="utilisateurs-actions">
          <!-- #787 : une page de liste ; le formulaire s'ouvre en panneau. #648 : seulement dans une école qui tient sa
               propre liste (capacité peutInscrireLocalement). -->
          <BaseButton
            v-if="auth.peutInscrireLocalement"
            ref="boutonNouvel"
            data-test="nouvel-utilisateur"
            :aria-expanded="panneauOuvert ? 'true' : 'false'"
            :aria-controls="PANNEAU"
            @click="panneauOuvert = !panneauOuvert"
          >{{ OUVRIR }}</BaseButton>
          <button @click="loadAllUsers(true)" class="refresh-btn" :disabled="loading">
            <i class="fa fa-refresh btn-icon"></i>
            <span class="btn-text">Actualiser</span>
          </button>
        </div>
      </div>

      <!-- Une création, même incertaine, fait relire la liste ; le compte créé y est mis en évidence. -->
      <CompteCreation
        v-if="auth.peutInscrireLocalement && panneauOuvert"
        :id="PANNEAU"
        @cree="apresCreation"
        @incertain="loadAllUsers(true)"
        @affecter="affecter"
        @fermer="fermerPanneau"
      />

      <!-- Compteurs MESURÉS : `null` quand la ressource n'a pas répondu, jamais
           un `.length` de tableau vide qui ferait passer une panne pour un fait. -->
      <UsersStatsCards
        :total="totalComptes"
        :etudiants="counts.etudiants"
        :enseignants="counts.enseignants"
        :encadrement="counts.encadrement"
        :classes="counts.classes"
      />

      <UsersFilters
        v-model:search="searchQuery"
        v-model:role="filterRole"
        v-model:classe="filterClasse"
        v-model:statut="filterStatut"
        :classes="classes"
      />

      <!-- Loading State -->
      <div v-if="loading" class="loading-state">
        <div class="spinner"></div>
        <p class="loading-text">Chargement des utilisateurs...</p>
        <p v-if="loadingProgress" class="loading-progress">{{ loadingProgress }}</p>
      </div>

      <!-- Chargement terminé. Il n'y a PLUS d'écran d'erreur plein cadre : une
           ressource en panne ne doit pas emporter celles qui ont abouti (un échec
           total des étudiants effaçait les enseignants pourtant chargés). Chaque
           ressource manquante se signale par sa propre bannière, sans rien cacher. -->
      <template v-else>
        <div v-for="notice in notices" :key="notice" class="partial-warning" role="alert">
          <i class="fa fa-exclamation-circle" aria-hidden="true"></i>
          <span>{{ notice }}</span>
          <button v-if="peutReessayer(notice)" @click="loadAllUsers(true)" class="partial-retry">Réessayer</button>
        </div>

        <!-- Empty State -->
        <div v-if="filteredUsers.length === 0" class="empty-state">
          <i class="fa fa-users empty-icon"></i>
          <h3 class="empty-title">{{ notices.length > 0 ? 'Liste indisponible' : 'Aucun Utilisateur Trouvé' }}</h3>
          <p class="empty-message" v-if="searchQuery || filterRole !== 'all' || filterClasse !== 'all' || filterStatut !== 'all'">
            Aucun résultat pour les filtres sélectionnés. Essayez de modifier vos critères.
          </p>
          <!-- Une source en échec (bannières ci-dessus) : la liste vide n'est pas un constat. -->
          <p class="empty-message" v-else-if="notices.length > 0">
            Aucune liste n'a pu être chargée entièrement : voir les avertissements ci-dessus.
          </p>
          <p class="empty-message" v-else>
            Aucun utilisateur n'a été trouvé.
          </p>
        </div>

        <!-- Users Table -->
        <UsersTable
          v-else
          :users="paginatedUsers"
          :courriel-en-evidence="courrielEnEvidence"
          :sort-field="sortField"
          :sort-asc="sortAsc"
          v-model:current-page="currentPage"
          :total-pages="totalPages"
          :filtered-count="filteredUsers.length"
          @sort="sortBy"
          @select="selectUser"
        />
      </template>

      <UserDetailModal :user="selectedUser" @close="closeModal">
        <!-- #656 (b) : modifier, désactiver, mot de passe. Un acte qui change la liste la fait relire. -->
        <template #actions>
          <CompteActions :ligne="selectedUser" @fait="apresActe" @incertain="loadAllUsers(true)" />
        </template>
      </UserDetailModal>
    </div>
  </DashboardLayout>
</template>

<script setup>
/**
 * Gestion des utilisateurs (admin). Orchestrateur (#G1 ≤300) : la donnée et la
 * logique vivent dans useAdminUsers ; l'UI est composée de UsersStatsCards,
 * UsersFilters, UsersTable et UserDetailModal.
 */
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import UserDetailModal from '@/components/admin/UserDetailModal.vue'
import UsersStatsCards from '@/components/admin/UsersStatsCards.vue'
import UsersFilters from '@/components/admin/UsersFilters.vue'
import UsersTable from '@/components/admin/UsersTable.vue'
import CompteCreation from '@/components/admin/CompteCreation.vue'
import CompteActions from '@/components/admin/CompteActions.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAdminUsers } from '@/composables/useAdminUsers'
import { useNouvelUtilisateur } from '@/composables/useNouvelUtilisateur'

const {
  classes, loading, loadingProgress, counts, notices, selectedUser,
  searchQuery, filterRole, filterClasse, filterStatut, currentPage, sortField, sortAsc,
  filteredUsers, totalPages, paginatedUsers, totalComptes,
  sortBy, selectUser, closeModal, loadAllUsers, peutReessayer, allerAuCourriel,
} = useAdminUsers()

const auth = useAuthStore()

// #787 : « Nouvel utilisateur » ouvre le formulaire en panneau (useNouvelUtilisateur).
const OUVRIR = 'Nouvel utilisateur'
const PANNEAU = 'nouvel-utilisateur-panneau'
const { panneauOuvert, boutonNouvel, courrielEnEvidence, fermerPanneau, apresCreation } = useNouvelUtilisateur({
  relire: loadAllUsers, allerAuCourriel,
})

// #869 (ENS03) : « Affecter des matières et des classes » ouvre, sur la page des enseignants, la fenêtre des
// affectations de l'enseignant créé (`?affecter=<id>`, id LOCAL rendu par `POST /users`).
const router = useRouter()
const affecter = (compte) => router.push({ path: '/admin/enseignants', query: { affecter: String(compte.id) } })

/**
 * Après un acte sur un compte (#656 b) : une modification ou une désactivation change la liste, la fiche se ferme et
 * la liste est relue. Un mot de passe défini, ou un lien d'activation renvoyé (#788), ne change rien à la liste : la
 * fiche reste ouverte, sur son annonce.
 */
function apresActe({ acte }) {
  if (acte === 'mot_de_passe' || acte === 'lien_renvoye') return
  closeModal()
  loadAllUsers(true)
}
</script>

<style scoped lang="scss">
@use '../../assets/styles/admin-shared';

/* #778 : aucune largeur maximale — un formulaire occupe toute la largeur de la page. */
.admin-users-container {
  padding: var(--spacing-xl);
}

.btn-icon {
  font-size: 1.25rem;
}

/* #787 : « Nouvel utilisateur » à côté d'« Actualiser », sur une ligne, aux deux tailles. */
.utilisateurs-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-sm);
}

/* Loading State */
.loading-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 4rem 2rem;
}

.spinner {
  width: 48px;
  height: 48px;
  border: 4px solid var(--border-primary);
  border-top-color: var(--primary-color);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.loading-text {
  margin-top: var(--spacing-lg);
  color: var(--text-secondary);
  font-size: var(--font-size-md);
}

.loading-progress {
  color: var(--text-tertiary);
  font-size: var(--font-size-sm);
  margin-top: var(--spacing-xs);
}

/* Empty State (les règles .error-* ont disparu avec l'écran d'erreur plein cadre) */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 4rem 2rem;
  text-align: center;
}

.empty-title {
  font-size: var(--font-size-xl);
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: var(--spacing-sm);
}

/* Bannière d'avertissement : triplet de tokens ADAPTATIF (bg/border/text varient
   ensemble par thème) — jamais un token de palette figée apparié à un token
   sémantique, ce qui produit un contraste illisible en thème sombre. */
.partial-warning {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  padding: var(--spacing-md) var(--spacing-lg);
  margin-bottom: var(--spacing-lg);
  background: var(--warning-bg);
  border: 1px solid var(--warning-border);
  border-radius: var(--radius-lg);
  color: var(--warning-text);
  font-size: 0.9375rem;
}

.partial-retry {
  margin-left: auto;
  padding: var(--spacing-xs) var(--spacing-md);
  background: transparent;
  border: 1px solid var(--warning-border);
  border-radius: var(--radius-md);
  color: var(--warning-text);
  cursor: pointer;
  font-weight: 600;
  white-space: nowrap;
}

.partial-retry:hover {
  opacity: 0.85;
}

.empty-icon {
  font-size: 4rem;
  color: var(--text-tertiary);
  margin-bottom: var(--spacing-lg);
}

.empty-message {
  color: var(--text-secondary);
  max-width: 400px;
}

@media (max-width: 768px) {
  .admin-users-container {
    padding: var(--spacing-md);
  }

  .header-section {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>

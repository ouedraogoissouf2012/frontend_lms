<template>
  <DashboardLayout>
    <div class="seances-container">
      <!-- Header -->
      <div class="page-header">
        <div class="header-content">
          <i class="fa fa-dot-circle-o page-icon"></i>
          <div>
            <h1 class="page-title">Mes Séances</h1>
            <p class="page-subtitle">Gérez vos cours et visioconférences</p>
          </div>
        </div>
        <SeanceCreateAction :matieres="matieres" @created="mettreEnEvidence($event, loadSeances)" />
      </div>

      <!-- Loading State -->
      <ContentLoader v-if="loading" text="Chargement des séances..." />

      <!-- Error State -->
      <div v-else-if="error" class="error-state">
        <div class="error-content">
          <i class="fa fa-exclamation-triangle error-icon"></i>
          <div>
            <h3 class="error-title">Erreur de chargement</h3>
            <p class="error-message">{{ error }}</p>
          </div>
        </div>
        <button v-if="canRetry" @click="loadSeances" class="btn-retry">
          <i class="fa fa-refresh icon"></i>
          Réessayer
        </button>
      </div>

      <template v-else>
        <!-- Filters Card -->
        <TeacherSeancesFilters
          :matieres="matieres"
          v-model:matiere-id="filters.matiere_id"
          v-model:visio-status="filters.visio_status"
          v-model:period="filters.period"
          v-model:type="filters.type"
          @apply="applyFilters"
          @reset="resetFilters"
        />
        <!-- #871 (SEA03) : la séance créée que les filtres masquent s'ouvre par un lien. -->
        <SeanceCreeeMasquee :id="idEnEvidence" :seances="filteredSeances" :chargement="loading" />

        <!-- Statistics -->
        <TeacherSeancesStats :stats="stats" />

        <!-- Séances List (#28 : carte extraite en sous-composant) -->
        <div v-if="filteredSeances.length > 0" class="seances-list">
          <SeanceCard
            v-for="seance in filteredSeances"
            :key="seance.id"
            :seance="seance"
            :is-enseignant="isEnseignant"
            :action-loading="actionLoading"
            :erreur-de-demarrage="erreursDeDemarrage[seance.id] ?? null"
            :entree-en-cours="entreeEnCours"
            :en-evidence="idEnEvidence === seance.id"
            @activate="handleActivateVisio"
            @start="handleStartVisio"
            @deactivate="handleDeactivateVisio"
            @join="handleJoinVisio"
            @end="handleEndVisio"
            @updated="loadSeances"
          />
        </div>

        <!-- Empty State -->
        <div v-else class="empty-state">
          <span class="empty-icon">◷</span>
          <h3 class="empty-title">Aucune séance trouvée</h3>
          <p class="empty-message">
            {{ filters.matiere_id || filters.visio_status || filters.type || filters.period !== 'all'
              ? 'Aucune séance ne correspond à vos filtres'
              : 'Vos prochaines séances apparaîtront ici' }}
          </p>
          <button v-if="filters.matiere_id || filters.visio_status || filters.type || filters.period !== 'all'"
                  @click="resetFilters"
                  class="btn-empty">
            Voir toutes les séances
          </button>
        </div>
      </template>
    </div>


  </DashboardLayout>
</template>

<script setup>
/**
 * Mes Séances (enseignant) (#H6 ≤300). Orchestrateur : données et logique dans
 * useTeacherSeances ; l'UI compose filtres (TeacherSeancesFilters), statistiques
 * (TeacherSeancesStats) et la liste de cartes (SeanceCard). Comportement et
 * rendu strictement identiques au `<script setup>` d'origine.
 */
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import SeanceCard from '@/components/seances/SeanceCard.vue'
import TeacherSeancesFilters from '@/components/seances/TeacherSeancesFilters.vue'
import TeacherSeancesStats from '@/components/seances/TeacherSeancesStats.vue'
import SeanceCreateAction from '@/components/seances/SeanceCreateAction.vue'
import SeanceCreeeMasquee from '@/components/seances/SeanceCreeeMasquee.vue'
import { useSeanceMiseEnEvidence } from '@/composables/useSeanceMiseEnEvidence'
import { useTeacherSeances } from '@/composables/useTeacherSeances'

const {
  matieres, loading, error, canRetry, actionLoading, erreursDeDemarrage, entreeEnCours, isEnseignant,
  filters, filteredSeances, stats,
  loadSeances, applyFilters, resetFilters,
  handleActivateVisio, handleDeactivateVisio, handleStartVisio,
  handleJoinVisio, handleEndVisio,
} = useTeacherSeances()
// #794 : au retour de la création, la séance créée est mise en évidence.
const { idEnEvidence, mettreEnEvidence } = useSeanceMiseEnEvidence()
</script>

<style scoped>
.seances-container {
  max-width: 1280px;
  margin: 0 auto;
  padding: 0;
}

/* Header */
.page-header {
  margin-bottom: 2rem;
}

.header-content {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.page-icon {
  font-size: 2.5rem;
  line-height: 1;
  flex-shrink: 0;
  color: var(--blue-500);
}

.page-title {
  font-size: 1.875rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.page-subtitle {
  font-size: 1rem;
  color: var(--text-secondary);
  margin: 0.25rem 0 0 0;
}

/* Error State */
.error-state {
  background: var(--correction-red-100);
  border: 1px solid var(--correction-red-200);
  border-radius: 0.75rem;
  padding: 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 2rem;
}

.error-content {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.error-icon {
  font-size: 2rem;
  line-height: 1;
}

.error-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--correction-red-600);
  margin: 0 0 0.25rem 0;
}

.error-message {
  font-size: 0.875rem;
  color: var(--correction-red-700);
  margin: 0;
}

.btn-retry {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  background: var(--red-600);
  color: white;
  border: none;
  border-radius: 0.5rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-retry:hover {
  background: var(--red-700);
}

/* Seances List */
.seances-list {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* Empty State */
.empty-state {
  text-align: center;
  padding: 4rem 2rem;
  background: var(--card-bg);
  border-radius: 0.75rem;
  box-shadow: var(--card-shadow);
}

.empty-icon {
  font-size: 6rem;
  line-height: 1;
  color: var(--text-tertiary);
  margin: 0 auto 1.5rem;
  display: block;
}

.empty-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 0.5rem 0;
}

.empty-message {
  font-size: 1rem;
  color: var(--text-secondary);
  margin: 0 0 1.5rem 0;
}

.btn-empty {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 0.5rem;
  font-size: 0.9375rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-empty:hover {
  background: var(--primary-hover);
  transform: translateY(-1px);
}

/* Responsive. #794 : les règles .seance-header, .seance-info-grid, .action-info, .action-buttons et .btn-action, inertes
   depuis l'extraction de SeanceCard (#28 : éléments internes à la carte, hors du scoping), sont retirées. */
@media (max-width: 768px) {
  .seances-container {
    padding: 0;
  }

  .page-title {
    font-size: 1.5rem;
  }
}
</style>

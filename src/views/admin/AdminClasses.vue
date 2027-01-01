<template>
  <DashboardLayout>
    <div class="classes-container">
      <!-- Header -->
      <div class="welcome-header">
        <i class="fa fa-home welcome-icon"></i>
        <div class="welcome-texte">
          <h1 class="page-title">Gestion des Classes</h1>
          <p class="page-subtitle">Gérez toutes les classes de l'établissement</p>
        </div>
        <!-- #867-a (CL01) : une école AUTONOME crée ses classes ici, dans une fenêtre sur la liste ; les autres n'en
             créent aucune ici (leurs classes viennent de leur logiciel de gestion). -->
        <button v-if="peutCreer" ref="boutonNouvelle" type="button" class="btn-nouvelle" @click="ouvrir">Nouvelle classe</button>
      </div>
      <ClasseCreeeAnnonce :classe="classeCreee" />
      <NouvelleClasseFenetre v-if="peutCreer" v-model="fenetreOuverte" @creee="surCreee" @incertaine="refreshInBackground" />

      <!-- Statistics -->
      <ClassesStatsCards v-if="!loading && !error" :stats="stats" />

      <!-- Filters -->
      <ClassesFilters
        v-if="!loading && !error"
        v-model:filiere-id="filters.filiere_id"
        v-model:niveau-id="filters.niveau_id"
        v-model:statut="filters.statut"
        :filieres="filieres"
        :niveaux="niveaux"
        @apply="applyFilters"
        @reset="resetFilters"
      />
      <!-- #707 : la période ; #921-a : par défaut toutes les périodes ; caché sans période. -->
      <FiltreDePeriode v-if="!loading && !error" v-model="choix" :periodes="periodes" />

      <!-- Loading state -->
      <ContentLoader v-if="loading" text="Chargement des classes..." />

      <!-- Error state -->
      <div v-else-if="error" class="error-state">
        <div class="error-icon"><i class="fa fa-exclamation-triangle"></i></div>
        <div class="error-content">
          <h3 class="error-title">Erreur de chargement</h3>
          <p class="error-message">{{ error }}</p>
        </div>
        <button v-if="canRetry" @click="loadClasses" class="error-retry-btn">
          <span class="btn-icon">🔄</span>
          Réessayer
        </button>
      </div>

      <!-- Classes Grid -->
      <div v-else-if="classesAffichees.length > 0" class="classes-grid">
        <ClassCard
          v-for="classe in classesAffichees"
          :key="classe.id"
          :classe="classe"
          @view="viewClasseDetails"
        />
      </div>

      <!-- #867-a (CL05) : l'école sans classe et l'absence de résultat pour ces filtres sont deux états distincts. -->
      <ClassesEtatVide
        v-else
        :etat="classes.length === 0 ? 'sans-classe' : 'aucun-resultat'"
        :peut-creer="peutCreer"
        @creer="ouvrir"
        @effacer="effacerLesFiltres"
      />
    </div>
  </DashboardLayout>
</template>

<script setup>
/**
 * Gestion des classes (admin). Orchestrateur (#G1 ≤300) : la donnée et la logique
 * vivent dans useAdminClasses ; l'UI est composée de ClassesStatsCards,
 * ClassesFilters et de la grille de ClassCard.
 */
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import ClassCard from '@/components/admin/ClassCard.vue'
import ClassesStatsCards from '@/components/admin/ClassesStatsCards.vue'
import ClassesFilters from '@/components/admin/ClassesFilters.vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import FiltreDePeriode from '@/components/admin/FiltreDePeriode.vue'
import NouvelleClasseFenetre from '@/components/admin/NouvelleClasseFenetre.vue'
import ClasseCreeeAnnonce from '@/components/admin/ClasseCreeeAnnonce.vue'
import ClassesEtatVide from '@/components/admin/ClassesEtatVide.vue'
import { computed, onMounted } from 'vue'
import { useAdminClasses } from '@/composables/useAdminClasses'
import { TOUTES, useFiltreDePeriode } from '@/composables/useFiltreDePeriode'
import { useNouvelleClasse } from '@/composables/useNouvelleClasse'
import { useAuthStore } from '@/stores/auth'

const {
  classes, filieres, niveaux, loading, error, canRetry, filters,
  filteredClasses, stats,
  loadClasses, refreshInBackground, applyFilters, resetFilters, viewClasseDetails,
} = useAdminClasses()

// #867-a (CL01) : « Nouvelle classe » pour une école autonome seulement ; un succès relit la liste au réseau.
const auth = useAuthStore()
const peutCreer = computed(() => auth.peutInscrireLocalement === true)
const { fenetreOuverte, classeCreee, boutonNouvelle, ouvrir, surCreee } = useNouvelleClasse(refreshInBackground)

// #707 : après les filtres de l'écran, la période. #921-a (décision du user du 25/12) : par défaut toutes les périodes,
// une classe sans période paraît sans manipulation.
const { periodes, choix, charger: chargerPeriodes, classeRetenue } = useFiltreDePeriode({ periodeEnCoursParDefaut: false })
const classesAffichees = computed(() => filteredClasses.value.filter(classeRetenue))
onMounted(chargerPeriodes)

/** #867-a (CL05) : « Effacer les filtres » efface AUSSI la période (un filtre comme les autres). */
function effacerLesFiltres() {
  resetFilters()
  choix.value = TOUTES
}
</script>

<style scoped>
.classes-container {
  padding: 2rem;
}

.welcome-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 2rem;
}

.welcome-texte {
  flex: 1;
}

.btn-nouvelle {
  padding: 0.75rem 1.5rem;
  border: none;
  border-radius: 0.5rem;
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  font-weight: 600;
  cursor: pointer;
}

.welcome-icon {
  font-size: 2.5rem;
  line-height: 1;
}

.page-title {
  font-size: 2rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.page-subtitle {
  font-size: 1rem;
  color: var(--text-secondary);
  margin-top: 0.25rem;
}

/* Class cards */
.classes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: 1.5rem;
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

.btn-icon {
  font-size: 1.25rem;
  line-height: 1;
}

/* Error State */
.error-state {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  padding: 1.5rem;
  background: var(--red-50);
  border: 1px solid var(--error-border);
  border-radius: 0.75rem;
  margin-bottom: 1.5rem;
}

.error-icon {
  font-size: 2rem;
  color: var(--red-600);
  flex-shrink: 0;
}

.error-content {
  flex: 1;
}

.error-title {
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--error-text);
  margin: 0 0 0.5rem 0;
}

.error-message {
  color: var(--red-700);
  margin: 0;
}

.error-retry-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  background: var(--red-600);
  color: white;
  border: none;
  border-radius: 0.5rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  flex-shrink: 0;
}

.error-retry-btn:hover {
  background: var(--red-700);
  transform: scale(1.02);
}

/* Responsive */
@media (max-width: 768px) {
  .classes-container {
    padding: 1rem;
  }

  .welcome-header {
    flex-wrap: wrap;
  }

  .btn-nouvelle {
    width: 100%;
  }

  .page-title {
    font-size: 1.5rem;
  }

  .classes-grid {
    grid-template-columns: 1fr;
  }

  .error-state {
    flex-direction: column;
    text-align: center;
  }

  .error-retry-btn {
    width: 100%;
  }
}</style>

<template>
  <div class="widget-card mb-6">
    <div class="widget-header">
      <BuildingLibraryIcon class="widget-icon text-purple-600" />
      <h2 class="widget-title">Classes</h2>
      <span v-if="classes.length > 0" class="widget-count">
        {{ displayedClasses.length }}/{{ classes.length }}
      </span>
      <router-link v-if="viewAllTo" :to="viewAllTo" class="view-all-link">
        Voir tout
      </router-link>
      <span v-if="loading" class="loading-indicator">Chargement...</span>
    </div>

    <div v-if="displayedClasses.length > 0" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      <div
        v-for="classe in displayedClasses"
        :key="classe.id"
        class="class-card"
      >
        <div class="class-header">
          <h3 class="class-name">{{ classe.name }}</h3>
          <span class="class-niveau">
            {{ classe.niveau?.name || VALEUR_ABSENTE.niveau }}
          </span>
        </div>
        <div v-if="classe.filiere" class="class-filiere">
          <span class="filiere-name">{{ classe.filiere.name }}</span> - {{ classe.filiere.code }}
        </div>
        <div class="class-footer">
          <div class="class-capacity">
            <AcademicCapIcon class="w-4 h-4" />
            <span>{{ formatCount(measureClassStudentCount(classe)) }}/{{ formatCount(measureClassCapacity(classe)) }}</span>
          </div>
          <span v-if="classe.is_active" class="active-badge">
            Active
          </span>
        </div>
      </div>
    </div>

    <div v-if="hiddenCount > 0" class="preview-footer">
      <span>{{ hiddenCount }} autre{{ hiddenCount > 1 ? 's' : '' }} classe{{ hiddenCount > 1 ? 's' : '' }} disponible{{ hiddenCount > 1 ? 's' : '' }}</span>
      <router-link v-if="viewAllTo" :to="viewAllTo" class="preview-link">
        Ouvrir la liste complète
      </router-link>
    </div>

    <div v-if="displayedClasses.length === 0 && !loading" class="empty-state-inline">
      <BuildingLibraryIcon class="empty-icon" />
      <p class="empty-message">Aucune classe disponible</p>
    </div>
  </div>
</template>

<script setup>
 /** Widget Classes d'AdminDashboard (#H3 ≤300). Présentation pure. */
import { VALEUR_ABSENTE } from '@/constants/valeursAbsentes'
import { computed } from 'vue'
import {
  AcademicCapIcon,
  BuildingLibraryIcon
} from '@heroicons/vue/24/outline'
import { formatCount } from '@/utils/formatters'
// Classes brutes de KLASSCI : on MESURE la charge utile, « — » quand elle ne dit rien.
import { measureClassCapacity, measureClassStudentCount } from '@/utils/classMeasures'

const props = defineProps({
  classes: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  limit: { type: Number, default: 6 },
  viewAllTo: { type: String, default: '/admin/classes' },
})

const displayedClasses = computed(() => {
  if (!props.limit || props.limit < 1) return props.classes
  return props.classes.slice(0, props.limit)
})

const hiddenCount = computed(() => Math.max(props.classes.length - displayedClasses.value.length, 0))
</script>

<style scoped>
/* Widget card */
.widget-card {
  background: var(--bg-primary);
  border-radius: 1rem;
  padding: 1.5rem;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.widget-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 1.25rem;
}

.widget-icon {
  width: 1.5rem;
  height: 1.5rem;
}

.widget-title {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
  flex: 1;
  min-width: 0;
}

.loading-indicator {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.widget-count {
  font-size: 0.8125rem;
  color: var(--text-secondary);
  white-space: nowrap;
}

.view-all-link,
.preview-link {
  font-size: 0.875rem;
  color: var(--blue-500);
  text-decoration: none;
  font-weight: 600;
  white-space: nowrap;
}

.view-all-link:hover,
.preview-link:hover {
  color: var(--color-info-strong);
  text-decoration: underline;
}

/* Class card */
.class-card {
  background: var(--bg-primary);
  padding: 1rem;
  border-radius: 0.75rem;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
  transition: all 0.2s;
}

.class-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.class-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;
}

.class-name {
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
  overflow-wrap: anywhere;
}

.class-niveau {
  padding: 0.25rem 0.5rem;
  background: var(--indigo-100);
  color: var(--violet-800);
  border-radius: 0.25rem;
  font-size: 0.75rem;
}

.class-filiere {
  font-size: 0.875rem;
  color: var(--text-secondary);
  margin-bottom: 0.75rem;
}

.filiere-name {
  font-weight: 600;
}

.class-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.875rem;
}

.class-capacity {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-secondary);
}

.active-badge {
  padding: 0.25rem 0.5rem;
  background: var(--success-bg);
  color: var(--success-text);
  border-radius: 0.25rem;
  font-size: 0.75rem;
}

.preview-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-primary);
  color: var(--text-secondary);
  font-size: 0.875rem;
}

/* Empty state inline */
.empty-state-inline {
  padding: 3rem 2rem;
  text-align: center;
}

.empty-icon {
  width: 3rem;
  height: 3rem;
  margin: 0 auto 1rem;
  color: var(--text-tertiary);
}

.empty-message {
  color: var(--text-secondary);
}

@media (max-width: 640px) {
  .widget-header,
  .preview-footer {
    align-items: flex-start;
    flex-wrap: wrap;
  }
}
</style>

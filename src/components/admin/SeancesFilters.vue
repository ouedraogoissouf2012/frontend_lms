<template>
  <div class="filters-card">
    <div class="filters-grid">
      <!-- #871 (SEA03, SEA05) : le serveur lit d'aujourd'hui à aujourd'hui + N jours ; les choix le disent. -->
      <div class="filter-group">
        <label class="filter-label" for="dates-des-seances">Dates des séances</label>
        <select id="dates-des-seances" v-model="days" @change="$emit('change')" class="filter-select">
          <option v-for="c in DATES_DES_SEANCES" :key="c.valeur" :value="c.valeur">{{ c.libelle }}</option>
        </select>
      </div>

      <div class="filter-group">
        <label class="filter-label">Enseignant</label>
        <select v-model="teacherId" @change="$emit('change')" class="filter-select">
          <option value="">Tous les enseignants</option>
          <option v-for="teacher in teachers" :key="teacher.id" :value="teacher.id">
            {{ teacher.nom }} {{ teacher.prenom }}
          </option>
        </select>
      </div>

      <div class="filter-group">
        <label class="filter-label">Classe</label>
        <select v-model="classeId" @change="$emit('change')" class="filter-select">
          <option value="">Toutes les classes</option>
          <option v-for="classe in classes" :key="classe.id" :value="classe.id">
            {{ classe.name || classe.libelle }}
          </option>
        </select>
      </div>

      <div class="filter-group">
        <label class="filter-label">Type</label>
        <select v-model="type" name="type" @change="$emit('change')" class="filter-select">
          <option value="">Tous les types</option>
          <option v-for="t in TYPES_DE_SEANCE" :key="t.valeur" :value="t.valeur">{{ t.libelle }}</option>
        </select>
      </div>

      <div class="filter-group">
        <label class="filter-label">Statut</label>
        <select v-model="status" @change="$emit('change')" class="filter-select">
          <option value="">Tous les statuts</option>
          <option value="active">Actives</option>
          <option value="scheduled">Planifiées</option>
          <option value="completed">Terminées</option>
        </select>
      </div>
    </div>
    <!-- #871 (SEA03) : les bornes que le serveur a lues (`meta`), jamais déduites du choix. -->
    <p v-if="phrase" class="filter-bornes">{{ phrase }}</p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { TYPES_DE_SEANCE } from '@/constants/typesDeSeance'
import { DATES_DES_SEANCES, phraseDesBornes } from '@/utils/datesAVenir'

/**
 * Barre de filtres d'AdminSeances (#G1 ≤300). Dates / enseignant / classe / statut
 * en v-model (defineModel) ; les listes enseignants & classes sont des props ; `bornes`, celles
 * que le serveur a lues (#871) ;
 * émet `change` à chaque modification pour déclencher le rechargement. Aucun appel API.
 */
const days = defineModel('days', { default: '30' })
const teacherId = defineModel('teacherId', { default: '' })
const classeId = defineModel('classeId', { default: '' })
const status = defineModel('status', { default: '' })
// #675 (lms_backend#1668) : le type, envoyé au serveur (`type`).
const type = defineModel('type', { default: '' })

const props = defineProps({
  teachers: { type: Array, default: () => [] },
  classes: { type: Array, default: () => [] },
  // #871 : `{ date_debut, date_fin }` de `meta`, ou null.
  bornes: { type: Object, default: null },
})
const phrase = computed(() => phraseDesBornes(props.bornes, 'Séances'))

defineEmits(['change'])
</script>

<style scoped>
/* Filters */
.filters-card {
  background: var(--card-bg);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-xl);
  box-shadow: var(--shadow-sm);
}

.filters-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--spacing-md);
}

.filter-group {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.filter-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.filter-select {
  padding: var(--spacing-sm) var(--spacing-md);
  background: var(--bg-primary);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  font-size: 0.875rem;
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s;
}

.filter-select:hover {
  border-color: var(--primary-color);
}

.filter-select:focus {
  outline: none;
  border-color: var(--primary-color);
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.filter-bornes {
  margin: var(--spacing-md) 0 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

/* Responsive */
@media (max-width: 768px) {
  .filters-grid {
    grid-template-columns: 1fr;
  }
}
</style>

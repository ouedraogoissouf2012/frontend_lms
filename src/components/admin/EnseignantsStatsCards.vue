<template>
  <div class="stats-grid">
    <div v-for="c in cartes" :key="c.cle" class="stat-card" :data-compteur="c.cle">
      <i class="fa stat-icon" :class="c.icone" aria-hidden="true"></i>
      <div class="stat-details">
        <span class="stat-value"><CountValue :value="c.valeur" /></span>
        <span class="stat-label">{{ accorder(c.valeur, c.singulier, c.pluriel) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * Cartes de statistiques d'AdminEnseignants (#G1 ≤300). Présentation pure.
 * `null` = non mesuré (liste jamais chargée) : rendu « — », jamais 0.
 *
 * #869 (recette du 22/12) : chaque libellé s'accorde à son nombre (ENS08 : « 1 enseignant », « 1 classe assignée ») ;
 * « Actifs » devient « Affectés » — ce qu'il compte : les enseignants qui ont au moins une matière ou une classe — et
 * le COMPTE se compte à part, « Comptes activés » (ENS07), là seulement où l'activation est suivie (`suiviDesComptes`).
 */
import { computed } from 'vue'
import CountValue from '@/components/common/CountValue.vue'
import { accorder } from '@/utils/affectations'

const props = defineProps({
  enseignants: { type: Number, default: null },
  totalMatieres: { type: Number, default: null },
  totalClasses: { type: Number, default: null },
  affectes: { type: Number, default: null },
  comptesActives: { type: Number, default: null },
  suiviDesComptes: { type: Boolean, default: false },
})

const cartes = computed(() => [
  { cle: 'enseignants', icone: 'fa-user', valeur: props.enseignants, singulier: 'Enseignant', pluriel: 'Enseignants' },
  { cle: 'matieres', icone: 'fa-book', valeur: props.totalMatieres, singulier: 'Matière assignée', pluriel: 'Matières assignées' },
  { cle: 'classes', icone: 'fa-building', valeur: props.totalClasses, singulier: 'Classe assignée', pluriel: 'Classes assignées' },
  { cle: 'affectes', icone: 'fa-sun-o', valeur: props.affectes, singulier: 'Affecté', pluriel: 'Affectés' },
  ...(props.suiviDesComptes
    ? [{ cle: 'comptes-actives', icone: 'fa-check-circle', valeur: props.comptesActives, singulier: 'Compte activé', pluriel: 'Comptes activés' }]
    : []),
])
</script>

<style scoped lang="scss">
@use '../../assets/styles/admin-shared';

/* Stats Grid */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: var(--spacing-lg);
  margin-bottom: var(--spacing-xl);
}

.stat-icon {
  font-size: 2rem;
  width: 56px;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--primary-gradient);
  border-radius: var(--radius-lg);
}

.stat-value {
  font-size: var(--font-size-3xl);
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1;
}

.stat-label {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
  margin-top: var(--spacing-xs);
}

/* Responsive */
@media (max-width: 768px) {
  .stats-grid {
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  }
}
</style>

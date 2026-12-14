<template>
  <section class="stats" aria-label="Compteurs">
    <div class="stats-grid">
      <div v-for="c in CARTES" :key="c.cle" class="stat-card">
        <i :class="['fa', c.icone, 'stat-icon']" aria-hidden="true"></i>
        <div class="stat-details">
          <span class="stat-value">{{ formatCount(valeurs[c.cle]) }}</span>
          <span class="stat-label">{{ c.libelle }}</span>
        </div>
      </div>
    </div>
    <!-- #787 : ce que compte chaque carte, dit à l'écran. Le chiffre « Comptes » concorde avec la liste. -->
    <p class="stats-explication" data-test="explication-compteurs">{{ EXPLICATION }}</p>
  </section>
</template>

<script setup>
/**
 * Cartes de statistiques d'AdminUsers (#G1 ≤300). Présentation pure.
 *
 * #787 (« 0 Total Utilisateurs » avec l'admin en liste) : « Comptes » est le nombre de LIGNES de la liste
 * (`totalComptes`, useAdminUsers) ; « Inscrits en classe » reste l'effectif inscrit (places occupées), la même
 * dérivation que le tableau de bord ; « Encadrement » compte les administrateurs et les coordinateurs.
 */
import { computed } from 'vue'
import { formatCount } from '@/utils/formatters'

// `null` = NON MESURÉ (la ressource n'a pas répondu) → rendu « — ». Le défaut
// était 0, ce qui présentait une panne de chargement comme un comptage nul :
// l'écran affichait « 0 Étudiants » alors qu'aucun appel n'avait abouti.
const props = defineProps({
  total: { type: Number, default: null },
  etudiants: { type: Number, default: null },
  enseignants: { type: Number, default: null },
  encadrement: { type: Number, default: null },
  classes: { type: Number, default: null },
})

const CARTES = Object.freeze([
  { cle: 'total', libelle: 'Comptes', icone: 'fa-users' },
  { cle: 'etudiants', libelle: 'Inscrits en classe', icone: 'fa-graduation-cap' },
  { cle: 'enseignants', libelle: 'Enseignants', icone: 'fa-user' },
  { cle: 'encadrement', libelle: 'Encadrement', icone: 'fa-id-badge' },
  { cle: 'classes', libelle: 'Classes', icone: 'fa-building' },
])

const EXPLICATION = 'Comptes : toutes les lignes de la liste (élèves, enseignants, encadrement). Inscrits en classe : '
  + 'les places occupées dans les classes. Encadrement : administrateurs et coordinateurs.'

const valeurs = computed(() => ({ ...props }))
</script>

<style scoped lang="scss">
@use '../../assets/styles/admin-shared';

.stats {
  margin-bottom: var(--spacing-xl);
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: var(--spacing-lg);
}

.stats-explication {
  margin: var(--spacing-sm) 0 0;
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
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
  font-size: var(--font-size-2xl);
  font-weight: 700;
  color: var(--text-primary);
}

.stat-label {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}
</style>

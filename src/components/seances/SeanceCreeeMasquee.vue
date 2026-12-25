<template>
  <p v-if="masquee" class="seance-creee-masquee" role="status">
    Les filtres actuels masquent la séance que vous venez de créer.
    <router-link :to="`/seances/${id}`" class="seance-creee-lien">Ouvrir la séance</router-link>
  </p>
</template>

<script setup>
/**
 * #871 (SEA03) — la séance qu'on vient de créer, quand les filtres de la liste la masquent (dates, classe, période) :
 * elle s'ouvre par un lien vers sa fiche, plutôt que d'être recréée. Rien pendant le chargement (la liste n'est pas
 * encore relue), rien quand elle paraît, rien sans séance créée.
 */
import { computed } from 'vue'

const props = defineProps({
  // L'id de la séance créée (`useSeanceMiseEnEvidence`), ou null.
  id: { type: [Number, String], default: null },
  // Les séances que la liste AFFICHE, filtres appliqués.
  seances: { type: Array, default: () => [] },
  chargement: { type: Boolean, default: false },
})

const masquee = computed(() => props.id != null && !props.chargement
  && !props.seances.some((s) => String(s?.id) === String(props.id)))
</script>

<style scoped>
.seance-creee-masquee {
  margin: 0 0 var(--spacing-lg);
  padding: var(--spacing-md) var(--spacing-lg);
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  color: var(--text-primary);
}

.seance-creee-lien {
  margin-left: var(--spacing-sm);
  font-weight: 600;
  color: var(--primary-color);
}
</style>

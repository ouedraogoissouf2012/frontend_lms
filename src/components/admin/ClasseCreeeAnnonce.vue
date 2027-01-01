<template>
  <!-- Région présente DÈS le montage (une région ajoutée plus tard n'est pas annoncée) ; seul son contenu change. -->
  <p class="classe-creee" :class="{ banner: classe }" role="status" aria-live="polite">
    <template v-if="classe">
      Classe « {{ classe.libelle }} » créée.
      <router-link :to="{ name: 'classe-details-local', params: { id: classe.id } }">Voir la classe</router-link>
    </template>
  </p>
</template>

<script setup>
/**
 * #867-a (décision du 23/12) : après une création en fenêtre, l'écran dit la classe créée et propose « Voir la classe »
 * (la fiche d'une classe LOCALE : seule une école autonome crée une classe).
 */
defineProps({
  classe: { type: Object, default: null },
})
</script>

<style scoped>
.classe-creee {
  margin: 0;
}

.banner {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-md);
  color: var(--text-primary);
}

.banner a {
  margin-left: var(--spacing-sm);
  font-weight: 600;
  color: var(--primary-color);
}
</style>

<template>
  <span v-if="facultative === true" class="seance-facultative-badge">Facultatif</span>
</template>

<script setup>
/**
 * #913 (lms_backend#1958) : une séance FACULTATIVE le dit, à côté de son type, sur les cartes des trois écrans, dans la
 * fenêtre de l'emploi du temps et sur la fiche. Seul `true` l'affiche : une séance obligatoire, ou dont le serveur ne
 * dit rien, n'en montre aucun (l'écran ne suppose rien). La valeur vient du serveur, seul juge selon l'école.
 */
defineProps({
  facultative: { type: Boolean, default: false },
})
</script>

<style scoped>
/* Le trait discontinu distingue l'option du badge de type (trait plein), dans les mêmes couleurs du thème. */
.seance-facultative-badge {
  display: inline-block;
  padding: 0.125rem 0.5rem;
  border: 1px dashed var(--border-primary);
  border-radius: 999px;
  font-size: 0.75rem;
  color: var(--text-secondary);
}

/* Après le badge de type, un écart ; seul, aucun. */
.seance-type-badge + .seance-facultative-badge {
  margin-left: 0.375rem;
}
</style>

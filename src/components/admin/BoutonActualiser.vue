<template>
  <!-- #786 : un bouton carré (44 × 44, cible tactile), nommé pour un lecteur d'écran ; son icône est décorative. -->
  <button type="button" class="bouton-actualiser" :aria-label="libelle" :title="libelle">
    <ArrowPathIcon class="bouton-actualiser__icone" aria-hidden="true" />
  </button>
</template>

<script setup>
/**
 * Le bouton « Actualiser » d'une page de liste. Il ne doit pas vivre dans un `.header-actions` : la règle mobile
 * globale (`src/assets/styles/mobile/_navigation.css`) en étire chaque enfant à 100 % de large, et ce bouton à icône
 * seule y devenait un long rectangle vide (#786, remarque n° 8). Le clic passe par l'attribut natif (`@click`).
 */
import { ArrowPathIcon } from '@heroicons/vue/24/outline'

defineProps({
  libelle: { type: String, default: 'Actualiser la liste' },
})
</script>

<style scoped>
.bouton-actualiser {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  color: var(--text-primary);
  cursor: pointer;
  transition: background 0.2s, transform 0.2s;
}

.bouton-actualiser:hover {
  background: var(--bg-hover);
  transform: rotate(180deg);
}

.bouton-actualiser__icone {
  width: 1.25rem;
  height: 1.25rem;
}
</style>

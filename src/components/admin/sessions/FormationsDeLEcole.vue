<template>
  <section class="formations" aria-labelledby="formations-titre">
    <h3 id="formations-titre">Formations de l'école</h3>
    <!-- La lecture qui a échoué est aussi dite en alerte dans la fenêtre « Nouvelle session », où elle bloque la création. -->
    <p v-if="erreur" class="formations__vide">{{ erreur }}</p>
    <p v-else-if="programmes.length === 0" class="formations__vide">Aucune formation pour l'instant.</p>
    <!-- tabindex : une liste qui défile se parcourt aussi au clavier. -->
    <ul v-else class="formations__liste" tabindex="0" aria-labelledby="formations-titre">
      <li v-for="p in programmes" :key="p.id" class="formation">
        <span class="formation__titre">{{ libelleProgramme(p) }}</span>
        <span v-if="p.id === nouveauId" class="formation__nouvelle">Nouvelle</span>
      </li>
    </ul>
    <p v-if="tronques" class="formations__vide">Seules les {{ PROGRAMMES_PAGES_MAX * 100 }} premières formations sont listées.</p>
  </section>
</template>

<script setup>
/**
 * #783 (D2 de l'ARRÊT 1) — les formations de l'école : celle qui vient d'être créée se voit, marquée « Nouvelle ».
 * #867-b : une carte de la page, sur la liste des sessions ; la formation se crée dans sa fenêtre. Le contrat d'aujourd'hui (GET /programs) ne rend que le titre et la version : la
 * description, le nombre de périodes et la modification attendent lms_backend#1904. Rien n'est déduit des périodes
 * chargées (paginées, archivées masquées) : ce serait un compte inventé.
 */
import { PROGRAMMES_PAGES_MAX, libelleProgramme } from '@/composables/useAdminTrainingSessions'

defineProps({
  programmes: { type: Array, default: () => [] },
  erreur: { type: String, default: '' },
  tronques: { type: Boolean, default: false },
  nouveauId: { type: Number, default: null },
})
</script>

<style scoped>
.formations {
  display: grid;
  gap: var(--spacing-sm);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-md);
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
}

.formations h3 {
  margin: 0;
  font-weight: 600;
  color: var(--text-primary);
}

.formations__vide {
  margin: 0;
  color: var(--text-secondary);
}

.formations__liste {
  display: grid;
  gap: var(--spacing-xs);
  max-block-size: 16rem;
  margin: 0;
  padding: 0;
  overflow: auto;
  list-style: none;
}

.formation {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-xs) var(--spacing-sm);
  color: var(--text-primary);
}

.formation__nouvelle {
  padding: 0 var(--spacing-sm);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--success-text);
  background: var(--success-bg);
  border: 1px solid var(--success-border);
  border-radius: var(--radius-full);
}
</style>

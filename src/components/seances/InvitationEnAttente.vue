<template>
  <div v-if="invitation" class="invitation-en-attente" data-test="invitation-en-attente" role="note">
    <span class="invitation-etiquette">{{ invitation.libelle }}</span>
    <p class="invitation-explication">{{ invitation.explication }}</p>
    <router-link :to="invitation.lien.to" class="invitation-lien">{{ invitation.lien.texte }}</router-link>
  </div>
</template>

<script setup>
/**
 * #871-d (VIS04, recette du 22/12, p. 24) : sous le nom du responsable d'une séance, la gestion lit que son compte
 * attend son activation, comment finaliser son accès, et le chemin vers l'annuaire qui renvoie le lien. Rien n'est
 * rendu hors de cet état (invitationDuResponsable : seul `true`). Placé sur la carte de « Séances » (SeancesList), la
 * carte de la fiche de classe (ClasseUpcomingSeances) et l'en-tête de la fiche de la séance (SeanceDetailsHeader).
 */
import { computed } from 'vue'
import { invitationDuResponsable } from '@/utils/invitationDuResponsable'

const props = defineProps({
  // Le responsable de la séance (`seance.enseignant`), tel que le serveur le rend ; absent sans responsable.
  enseignant: { type: Object, default: null },
})

const invitation = computed(() => invitationDuResponsable(props.enseignant))
</script>

<style scoped>
/* Les couleurs d'avertissement du thème, définies en clair ET en sombre (_theme-light.css, _theme-dark.css). */
.invitation-en-attente {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.25rem;
  margin-top: 0.375rem;
  padding: 0.5rem 0.625rem;
  border: 1px solid var(--warning-border);
  border-radius: 0.5rem;
  background: var(--warning-bg);
  color: var(--warning-text);
  font-size: 0.8125rem;
  line-height: 1.35;
}

.invitation-etiquette {
  font-weight: 600;
}

.invitation-explication {
  margin: 0;
}

.invitation-lien {
  color: inherit;
  font-weight: 600;
  text-decoration: underline;
}
</style>

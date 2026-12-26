<template>
  <!-- #897 : l'écran du modérateur pendant l'enregistrement (VisioRoom ne le monte que pour lui, et que pendant). -->
  <section class="moderation-en-salle" aria-label="Enregistrement en cours, consignes et parole">
    <p v-for="phrase in phrases" :key="phrase" class="moderation-en-salle__consigne">{{ phrase }}</p>
    <h3 class="moderation-en-salle__titre">{{ TITRE_PAROLE }}</h3>
    <p v-if="parole.lignes.value.length === 0" class="moderation-en-salle__vide">{{ AUCUN_APPRENANT }}</p>
    <ul v-else class="moderation-en-salle__liste">
      <li v-for="ligne in parole.lignes.value" :key="ligne.userId" class="moderation-en-salle__apprenant">
        <span class="moderation-en-salle__nom">{{ ligne.nom }}</span>
        <button
          v-if="ligne.peutParler"
          type="button"
          class="moderation-en-salle__donner"
          :disabled="parole.etats.value[ligne.userId]?.envoi === true"
          @click="parole.donner(ligne.userId)"
        >
          {{ TITRE_PAROLE }}
        </button>
        <span v-else class="moderation-en-salle__sans">{{ SANS_CONSENTEMENT }}</span>
        <span
          v-if="parole.etats.value[ligne.userId]?.message"
          :role="parole.etats.value[ligne.userId].refus ? 'alert' : 'status'"
          class="moderation-en-salle__retour"
          :class="{ 'moderation-en-salle__retour--refus': parole.etats.value[ligne.userId].refus }"
        >{{ parole.etats.value[ligne.userId].message }}</span>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { onMounted, toRef } from 'vue'
import { useParoleEnSalle } from '@/composables/useParoleEnSalle'
import { AUCUN_APPRENANT, SANS_CONSENTEMENT, TITRE_PAROLE } from '@/constants/moderationEnSalle'

/**
 * #897 — ce que le modérateur lit et fait dans la salle pendant l'enregistrement : les consignes appliquées
 * (`useConsignesDeCaptation`, dans VisioRoom) et « Donner la parole » (`useParoleEnSalle`).
 */
const props = defineProps({
  seanceId: { type: [Number, String], default: null },
  phrases: { type: Array, default: () => [] },
  pouvantParler: { type: Array, default: () => [] },
  // #912 : la salle Jitsi (`participants`, `executer`), pour ouvrir le micro de l'apprenant à qui la parole est donnée.
  salle: { type: Object, default: null },
})

const parole = useParoleEnSalle({
  getSeanceId: () => props.seanceId,
  pouvantParler: toRef(props, 'pouvantParler'),
  salle: props.salle,
})

onMounted(() => { void parole.charger() })
</script>

<style scoped>
.moderation-en-salle {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.6rem 1rem;
  max-height: 40vh;
  overflow-y: auto;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-primary);
  color: var(--text-primary);
  font-size: 0.85rem;
}
.moderation-en-salle__consigne,
.moderation-en-salle__vide {
  margin: 0;
  color: var(--text-secondary);
}
.moderation-en-salle__titre {
  margin: 0.3rem 0 0;
  font-size: 0.9rem;
}
.moderation-en-salle__liste {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.moderation-en-salle__apprenant {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.moderation-en-salle__nom {
  font-weight: 600;
}
.moderation-en-salle__donner {
  border: 1px solid var(--border-primary);
  border-radius: 6px;
  padding: 0.25rem 0.7rem;
  background: var(--bg-primary);
  color: var(--text-primary);
  cursor: pointer;
  font-weight: 600;
}
.moderation-en-salle__donner:disabled {
  opacity: 0.6;
  cursor: progress;
}
.moderation-en-salle__sans,
.moderation-en-salle__retour {
  color: var(--text-secondary);
}
.moderation-en-salle__retour--refus {
  color: var(--color-danger-text);
}
</style>

<template>
  <div class="apercu" aria-live="polite" data-test="apercu-des-rappels">
    <h3 class="apercu-titre">Aperçu des envois</h3>
    <p class="apercu-exemple">Exemple : une séance le {{ exemple }}, heure de l’école.</p>
    <p v-if="apercu.aucun" class="apercu-aucun">{{ apercu.aucun }}</p>
    <template v-else>
      <ol class="apercu-envois">
        <li v-for="(envoi, rang) in apercu.envois" :key="envoi">
          <span class="apercu-rang" aria-hidden="true">{{ rang + 1 }}</span>
          <span>{{ envoi }}</span>
        </li>
      </ol>
      <p class="apercu-exemple">{{ apercu.destinataires }} {{ apercu.facultatives }}</p>
    </template>
  </div>
</template>

<script setup>
/**
 * L'aperçu des envois de la carte « Rappels de séance » (lms_backend#1936, R4) : présentation pure de
 * {@link apercuDesEnvois}, recalculé à chaque saisie. Rien n'est lu ni envoyé ici.
 */
import { computed } from 'vue'
import { FUSEAUX } from '@/constants/rappelsDeLEcole'
import { SEANCE_D_EXEMPLE, apercuDesEnvois, dateDeLApercu } from '@/utils/apercuDesRappels'

const props = defineProps({
  rappels: { type: Object, required: true },
  zone: { type: String, required: true },
})

const exemple = dateDeLApercu(SEANCE_D_EXEMPLE.debut)
const heure = computed(() => (FUSEAUX.find((fuseau) => fuseau.zone === props.zone) ?? FUSEAUX[0]).heure)
const apercu = computed(() => apercuDesEnvois(props.rappels, heure.value))
</script>

<style scoped>
.apercu {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  align-self: start;
  padding: 1rem;
  border-radius: 0.625rem;
  border: 1px solid var(--info-border);
  background: var(--info-bg);
}

.apercu-titre {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--info-text);
}

.apercu-exemple {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.apercu-envois {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.apercu-envois li {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: var(--text-primary);
}

.apercu-rang {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 1.375rem;
  height: 1.375rem;
  border-radius: 50%;
  border: 1px solid var(--info-border);
  background: var(--card-bg);
  color: var(--info-text);
  font-size: 0.75rem;
}

.apercu-aucun {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--warning-text);
}
</style>

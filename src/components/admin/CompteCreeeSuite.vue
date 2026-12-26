<template>
  <div class="creee-suite" data-test="suite-enseignant">
    <!-- ENS03 : l'invitation et les affectations, chacune son état ; un compte en attente peut déjà être affecté. -->
    <ul class="creee-etats">
      <li data-test="etat-invitation"><span class="creee-etiquette">Invitation :</span> {{ etatInvitation }}</li>
      <li data-test="etat-affectations"><span class="creee-etiquette">Affectations :</span> aucune matière ni classe pour l’instant.</li>
    </ul>
    <div v-if="auth.peutGererCatalogueLocal" class="creee-actions">
      <button type="button" class="creee-principal" data-test="affecter-maintenant" @click="$emit('affecter')">Affecter des matières et des classes</button>
      <button type="button" class="creee-secondaire" data-test="plus-tard" @click="$emit('plus-tard')">Plus tard</button>
    </div>
  </div>
</template>

<script setup>
/**
 * #869 (recette du 22/12, ENS03) — la suite d'un enseignant créé : l'état de son invitation (lu sur la réponse de
 * `POST /users`), celui de ses affectations (aucune, il vient de naître), et le choix « Affecter des matières et des
 * classes » ou « Plus tard ». Les affectations s'écrivent au programme des classes : offertes seulement à une école qui
 * tient son catalogue (`peutGererCatalogueLocal`, la porte du serveur).
 */
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'

const props = defineProps({ compte: { type: Object, required: true } })
defineEmits(['affecter', 'plus-tard'])

const auth = useAuthStore()
const etatInvitation = computed(() => (props.compte.activation_envoyee_a
  ? `envoyée à ${props.compte.activation_envoyee_a}, en attente d’activation.`
  : 'à transmettre par le lien d’activation ci-dessous, en attente d’activation.'))
</script>

<style scoped>
.creee-suite {
  display: grid;
  gap: var(--spacing-sm);
  padding: var(--spacing-md);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
}

.creee-etats {
  display: grid;
  gap: var(--spacing-xs);
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--text-primary);
}

.creee-etiquette {
  font-weight: 600;
}

.creee-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}

.creee-principal,
.creee-secondaire {
  padding: var(--spacing-sm) var(--spacing-lg);
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
}

.creee-principal {
  border: none;
  background: var(--primary-color);
  color: var(--white);
}

.creee-secondaire {
  border: 1px solid var(--border-primary);
  background: transparent;
  color: var(--text-primary);
}
</style>

<template>
  <Modal v-model="ouverte" :title="titre" size="formulaire">
    <form class="refus" novalidate @submit.prevent="confirmer">
      <!-- Région présente dès l'ouverture : une région ajoutée plus tard n'est pas annoncée. #779 (D3) : un refus raté
           se dit ICI, la fenêtre reste ouverte et le motif saisi est gardé. Derrière la surimpression, le bandeau de la
           page serait invisible : le refus raté deviendrait plus silencieux qu'avant. -->
      <p :id="ids.erreur" class="refus__erreur" :class="{ 'refus__erreur--visible': erreur }" role="alert">{{ erreur }}</p>

      <FormGrid>
        <div class="form-grid__pleine refus__champ">
          <label :for="ids.motif">Motif du refus</label>
          <textarea
            :id="ids.motif"
            ref="champ"
            v-model="motif"
            class="refus__motif"
            rows="5"
            minlength="10"
            aria-required="true"
            :aria-invalid="erreur ? 'true' : 'false'"
            :aria-describedby="erreur ? ids.erreur : undefined"
          />
        </div>
      </FormGrid>
    </form>

    <template #footer>
      <BaseButton variant="secondary" @click="ouverte = false">Annuler</BaseButton>
      <!-- aria-disabled, pas disabled : pendant l'envoi, le bouton garde le focus clavier. -->
      <BaseButton
        variant="danger"
        class="refus__confirmer"
        :aria-disabled="occupee ? 'true' : 'false'"
        @click="confirmer"
      >
        Refuser la demande
      </BaseButton>
    </template>
  </Modal>
</template>

<script setup>
/**
 * #779 — le refus d'une demande d'ouverture passe par une fenêtre de confirmation qui demande son motif. Avant, le
 * champ « Motif du refus » était ouvert sous chaque demande, même pour valider, et « Refuser » partait sans confirmer.
 *
 * Le motif est TENU ici et remis à zéro pour chaque nouvelle demande ; la page décide (`confirmer`) et dit l'issue
 * (`erreur`, `occupee`). Le compteur, la règle des 10 caractères affichée et le bouton inactif sous la règle sont
 * l'objet de #780.
 */
import { computed, nextTick, ref, useId, watch } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import BaseButton from '@/components/ui/BaseButton.vue'

const props = defineProps({
  show: { type: Boolean, default: false },
  /** La demande à refuser ; `null` quand la fenêtre est fermée. */
  demande: { type: Object, default: null },
  /** Le message d'un refus raté, à dire dans la fenêtre. */
  erreur: { type: String, default: '' },
  /** Un refus de cette demande est en vol. */
  occupee: { type: Boolean, default: false },
})
const emit = defineEmits(['update:show', 'confirmer'])

const ouverte = computed({ get: () => props.show, set: (v) => emit('update:show', v) })
const titre = computed(() => (props.demande ? `Refuser la demande de « ${props.demande.nom_ecole} »` : 'Refuser la demande'))

// Un id utilisable en sélecteur CSS, quel que soit le préfixe de useId.
const base = `refus-${useId().replace(/[^\w-]/g, '-')}`
const ids = Object.freeze({ motif: `${base}-motif`, erreur: `${base}-erreur` })

const motif = ref('')
const champ = ref(null)

// Une autre demande : un autre motif. La même, rouverte après un échec : le motif reste.
watch(() => props.demande?.id, () => { motif.value = '' })

// À l'ouverture, le focus va au champ du motif : c'est là que l'action continue.
watch(ouverte, async (estOuverte) => {
  if (!estOuverte) return
  await nextTick()
  champ.value?.focus()
})

function confirmer() {
  if (props.occupee) return
  emit('confirmer', motif.value)
}
</script>

<style scoped>
.refus {
  display: grid;
  gap: var(--spacing-sm);
}

.refus__erreur {
  margin: 0;
}

.refus__erreur--visible {
  padding: var(--spacing-sm) var(--spacing-md);
  color: var(--error-text);
  background: var(--error-bg);
  border: 1px solid var(--error-border);
  border-radius: var(--radius-md);
}

.refus__champ {
  display: grid;
  gap: var(--spacing-xs);
}

.refus__champ label {
  font-weight: 600;
  color: var(--text-primary);
}

.refus__motif {
  inline-size: 100%;
  padding: var(--spacing-sm);
  color: var(--text-primary);
  background: var(--bg-secondary);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  resize: vertical;
}

.refus__motif:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 1px;
}

.refus__confirmer[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>

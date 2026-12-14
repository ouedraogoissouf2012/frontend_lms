<template>
  <div class="saisie-entiere">
    <button
      type="button"
      class="saisie-entiere__pas"
      :aria-label="`Diminuer ${nomAccessible}`"
      :aria-disabled="aLaBorne(-1) ? 'true' : 'false'"
      @click="pas(-1)"
    >−</button>
    <input
      v-bind="$attrs"
      :value="modelValue"
      type="text"
      inputmode="numeric"
      size="4"
      maxlength="3"
      autocomplete="off"
      class="saisie-entiere__valeur"
      @input="$emit('update:modelValue', $event.target.value)"
    >
    <button
      type="button"
      class="saisie-entiere__pas"
      :aria-label="`Augmenter ${nomAccessible}`"
      :aria-disabled="aLaBorne(1) ? 'true' : 'false'"
      @click="pas(1)"
    >+</button>
  </div>
</template>

<script setup>
/**
 * #786 — un entier court entre deux boutons − et +, bornés. La saisie reste libre : son contrôle est celui du
 * formulaire (`entierBorne`, R1), et le 422 du serveur reste l'autorité (R4). Un pas part de la valeur lue ; une saisie
 * illisible repart de la borne basse. Le bouton à la borne est `aria-disabled` (il garde le focus) et sans effet.
 *
 * Les attributs (id, aria-describedby, aria-invalid, data-champ) vont à la saisie, pas au conteneur.
 */
import { entierBorne } from '@/composables/useMatiereCreation'

defineOptions({ name: 'SaisieEntiere', inheritAttrs: false })

const props = defineProps({
  modelValue: { type: [String, Number], default: '' },
  /** [min, max], les bornes du serveur (voir BORNES). */
  bornes: { type: Array, required: true },
  /** Ce que règlent les boutons, pour leur nom accessible : « le coefficient ». */
  nomAccessible: { type: String, required: true },
})

const emit = defineEmits(['update:modelValue'])

const lue = () => entierBorne(props.modelValue, props.bornes)

function aLaBorne(sens) {
  const n = lue()
  return n !== undefined && n === (sens < 0 ? props.bornes[0] : props.bornes[1])
}

function pas(sens) {
  if (aLaBorne(sens)) return
  const n = lue()
  emit('update:modelValue', String(n === undefined ? props.bornes[0] : n + sens))
}
</script>

<style scoped>
.saisie-entiere {
  display: inline-flex;
  align-items: stretch;
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  overflow: hidden;
  inline-size: fit-content;
}

.saisie-entiere__valeur {
  inline-size: 4ch;
  box-sizing: content-box;
  padding: var(--spacing-sm);
  border: none;
  border-inline: 1px solid var(--border-primary);
  background: transparent;
  color: var(--text-primary);
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.saisie-entiere__pas {
  min-inline-size: 2.5rem;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font-size: 1.125rem;
  font-weight: 600;
  cursor: pointer;
}

.saisie-entiere__pas:hover:not([aria-disabled='true']) {
  background: var(--bg-hover);
}

.saisie-entiere__pas[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.4;
}
</style>

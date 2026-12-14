<template>
  <div class="champ" :class="{ 'champ--invalide': erreur }">
    <label :for="idChamp" class="champ__etiquette">{{ etiquette }}</label>
    <p v-if="aide" :id="ids.aide" class="champ__aide">{{ aide }}</p>

    <!-- La saisie est celle de l'écran (input, textarea, select) : il la relie avec ce qu'il reçoit ici. -->
    <slot v-bind="{ id: idChamp, decritPar, invalide: Boolean(erreur) }" />

    <div v-if="regle || compteur" class="champ__pied">
      <p v-if="regle" :id="ids.regle" class="champ__regle">{{ regle }}</p>
      <!-- Ni région vivante ni description : le compteur se lit à l'œil, il n'est pas annoncé à chaque frappe. -->
      <p v-if="compteur" class="champ__compteur">{{ compteur }}</p>
    </div>

    <!-- Région présente DÈS le montage et reliée à la saisie : une erreur écrite plus tard se lit avec le champ. -->
    <p :id="ids.erreur" class="champ__erreur">{{ erreur }}</p>
  </div>
</template>

<script setup>
/**
 * #780 (règles R1 et R2 de ./README.md) — un champ de formulaire : son libellé, son aide, sa règle, son compteur et
 * son erreur, tous RELIÉS à la saisie (`for`, `aria-describedby`, `aria-invalid`). L'erreur s'affiche SOUS le champ,
 * jamais dans un bandeau de page hors de vue.
 *
 * La saisie est fournie par l'écran, par la fente par défaut, qui reçoit `{ id, decritPar, invalide }` :
 *
 *   <ChampFormulaire etiquette="Motif du refus" :regle="REGLE" :erreur="erreurs.motif">
 *     <template #default="{ id, decritPar, invalide }">
 *       <textarea :id="id" v-model="motif" :aria-describedby="decritPar" :aria-invalid="invalide ? 'true' : 'false'" />
 *     </template>
 *   </ChampFormulaire>
 *
 * Les ids des descriptions dérivent de celui du champ : `${id}-aide`, `${id}-regle`, `${id}-erreur` (un bouton
 * inactif peut ainsi renvoyer à la règle qui le retient). Présentationnel : ni appel, ni règle métier.
 */
import { computed, useId } from 'vue'

defineOptions({ name: 'ChampFormulaire' })

const props = defineProps({
  etiquette: { type: String, required: true },
  /** L'id de la saisie ; forgé s'il n'est pas donné. */
  id: { type: String, default: '' },
  aide: { type: String, default: '' },
  /** La règle connue avant l'envoi (« 10 caractères au moins »), affichée sous la saisie. */
  regle: { type: String, default: '' },
  /** Le compte affiché à côté de la règle (« 7 caractères ») : l'écran le calcule. */
  compteur: { type: String, default: '' },
  erreur: { type: String, default: '' },
})

// Un id utilisable en sélecteur CSS, quel que soit le préfixe de useId.
const idForge = `champ-${useId().replace(/[^\w-]/g, '-')}`
const idChamp = computed(() => props.id || idForge)
const ids = computed(() => ({ aide: `${idChamp.value}-aide`, regle: `${idChamp.value}-regle`, erreur: `${idChamp.value}-erreur` }))

/** Dans l'ordre de lecture : l'aide, la règle, puis l'erreur (toujours là, vide tant qu'il n'y en a pas). */
const decritPar = computed(() => [props.aide && ids.value.aide, props.regle && ids.value.regle, ids.value.erreur]
  .filter(Boolean)
  .join(' '))
</script>

<style scoped>
.champ {
  display: grid;
  gap: var(--spacing-xs);
  min-inline-size: 0;
}

.champ__etiquette {
  font-weight: 600;
  color: var(--text-primary);
}

.champ__aide,
.champ__regle,
.champ__compteur {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.champ__pied {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: var(--spacing-xs) var(--spacing-md);
}

.champ__compteur {
  margin-inline-start: auto;
  font-variant-numeric: tabular-nums;
}

.champ__erreur {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--error-text);
}

.champ__erreur:empty {
  display: none;
}

/* #817 : la saisie en erreur se distingue, pas seulement le texte sous elle. --error-text et non --error-border :
   en clair, --error-border (#fca5a5) sur blanc fait environ 1,9:1, sous le 3:1 de WCAG 1.4.11 pour le bord d'un
   composant ; --error-text le tient dans les deux thèmes. `.champ` élève la spécificité au-dessus de la classe
   propre de la saisie, posée par l'écran. */
.champ :slotted([aria-invalid='true']) {
  border-color: var(--error-text);
}

.champ :slotted([aria-invalid='true']:focus-visible) {
  outline: 2px solid var(--error-text);
  outline-offset: 1px;
}
</style>

<template>
  <div class="compte-form" data-form="renvoyer-lien">
    <p class="compte-erreur" role="alert">{{ erreur }}</p>
    <p class="compte-annonce" role="status" aria-live="polite">{{ annonce }}</p>
    <p class="compte-explication">
      « {{ ligne.name }} » n'a pas encore activé son compte. Un nouveau lien d'activation lui sera envoyé par courriel ;
      l'ancien cessera de valoir.
    </p>
    <div v-if="lienDeSecours" class="compte-explication">
      <label :for="`lien-secours-${ligne.lms_id}`">Lien d'activation à transmettre</label>
      <input
        :id="`lien-secours-${ligne.lms_id}`"
        :value="lienDeSecours"
        type="text"
        readonly
        data-champ="lien-secours"
        @focus="$event.target.select()"
      >
    </div>
    <!-- aria-disabled, pas disabled : le bouton cliqué garde le focus clavier. -->
    <button
      type="button"
      class="compte-btn"
      data-confirmer="renvoyer-lien"
      :aria-disabled="occupe ? 'true' : 'false'"
      @click="renvoyer"
    >
      Envoyer un nouveau lien
    </button>
  </div>
</template>

<script setup>
/**
 * Renvoyer le lien d'activation d'un compte en attente (#788, lms#1883). Ce panneau dit ce que fait l'acte avant de
 * l'envoyer. Émet `fait` (`{ acte: 'lien_renvoye' }`) et `incertain`.
 */
import { toRef } from 'vue'
import { useCompteRenvoiDuLien } from '@/composables/useCompteActes'

const props = defineProps({ ligne: { type: Object, required: true } })
const emit = defineEmits(['fait', 'incertain'])

const { erreur, annonce, occupe, lienDeSecours, renvoyer } = useCompteRenvoiDuLien({
  ligne: toRef(props, 'ligne'),
  onFait: (detail) => emit('fait', detail),
  onIncertain: () => emit('incertain'),
})
</script>

<style scoped lang="scss">
@use '../../assets/styles/compte-formulaire';
</style>

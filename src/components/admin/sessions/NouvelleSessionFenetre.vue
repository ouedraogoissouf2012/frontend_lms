<template>
  <!-- #867-b : une fenêtre modale de taille lg sur la liste (décision du 23/12, qui remplace la pleine largeur de #778).
       La surimpression ne ferme pas : un clic à côté ne perd pas une saisie ; Échap, ✕ et « Annuler » ferment. -->
  <Modal
    :model-value="modelValue"
    title="Nouvelle session"
    size="lg"
    :close-on-overlay="false"
    :occupe="formulaire?.occupe === true"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <PeriodeCreation
      ref="formulaire"
      :programmes="programmes"
      :programmes-erreur="programmesErreur"
      :programmes-tronques="programmesTronques"
      :formation-choisie="formationChoisie"
      @creee="$emit('creee', $event)"
      @annuler="$emit('update:modelValue', false)"
    />
  </Modal>
</template>

<script setup>
/**
 * La fenêtre « Nouvelle session » (#867-b, recette du 22/12 : UX01) : le formulaire de #784 ouvert sur la liste des
 * sessions, sans la quitter. Un succès rend la session créée (`creee`) ; l'écran ferme alors la fenêtre
 * (useFenetreDeCreation). Un refus reste dans la fenêtre, avec la saisie. Le contenu n'est monté que fenêtre ouverte :
 * rouvrir repart d'un formulaire vide, la formation présélectionnée (`formationChoisie`) comprise.
 */
import { ref } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import PeriodeCreation from '@/components/admin/sessions/PeriodeCreation.vue'

defineProps({
  modelValue: { type: Boolean, default: false },
  programmes: { type: Array, default: () => [] },
  programmesErreur: { type: String, default: '' },
  programmesTronques: { type: Boolean, default: false },
  /** La formation à présélectionner : celle qui vient d'être créée (#606, #783). */
  formationChoisie: { type: Number, default: null },
})

defineEmits(['update:modelValue', 'creee'])

const formulaire = ref(null)
</script>

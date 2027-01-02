<template>
  <!-- #867-b : une fenêtre modale de taille lg sur la liste (décision du 23/12, qui remplace la pleine largeur de #778).
       La surimpression ne ferme pas : un clic à côté ne perd pas une saisie ; Échap, ✕ et « Annuler » ferment. -->
  <Modal
    :model-value="modelValue"
    title="Nouvelle formation"
    size="lg"
    :close-on-overlay="false"
    :occupe="formulaire?.occupe === true"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <FormationCreation ref="formulaire" @creee="$emit('creee', $event)" @annuler="$emit('update:modelValue', false)" />
  </Modal>
</template>

<script setup>
/**
 * La fenêtre « Nouvelle formation » (#867-b, recette du 22/12 : UX01) : le formulaire de #783 ouvert sur la page des
 * sessions, sans la quitter. Un succès rend la formation créée (`creee`) ; l'écran ferme alors la fenêtre
 * (useFenetreDeCreation). Un refus reste dans la fenêtre, avec la saisie. Le contenu n'est monté que fenêtre ouverte.
 */
import { ref } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import FormationCreation from '@/components/admin/sessions/FormationCreation.vue'

defineProps({
  modelValue: { type: Boolean, default: false },
})

defineEmits(['update:modelValue', 'creee'])

const formulaire = ref(null)
</script>

<template>
  <!-- #867-a : une fenêtre modale de taille lg sur la liste (décision du 23/12, qui remplace la pleine largeur de #778).
       La surimpression ne ferme pas : un clic à côté ne perd pas une saisie ; Échap, ✕ et « Annuler » ferment. -->
  <Modal
    :model-value="modelValue"
    title="Nouvelle classe"
    size="lg"
    :close-on-overlay="false"
    :occupe="formulaire?.occupe === true"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <ClasseCreation ref="formulaire" @creee="surCreee" @incertaine="$emit('incertaine')" @annuler="$emit('update:modelValue', false)" />
  </Modal>
</template>

<script setup>
/**
 * La fenêtre « Nouvelle classe » (#867-a, recette du 22/12 : UX01, CL01, CL12) : le formulaire de #632 ouvert sur la
 * liste, sans la quitter. Un succès ferme la fenêtre et rend la classe créée (`creee`) ; une création incertaine
 * (`incertaine`) laisse la fenêtre ouverte, son message et la saisie, pendant que l'écran relit sa liste ; un refus
 * reste dans la fenêtre. Le contenu n'est monté que fenêtre ouverte : rouvrir repart d'un formulaire vide.
 */
import { ref } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import ClasseCreation from '@/components/admin/ClasseCreation.vue'

defineProps({
  modelValue: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'creee', 'incertaine'])

const formulaire = ref(null)

function surCreee(classe) {
  emit('creee', classe)
  emit('update:modelValue', false)
}
</script>

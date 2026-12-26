<template>
  <Modal :model-value="Boolean(ligne)" :title="titre" size="formulaire" class="programme-retrait" @close="$emit('fermer')">
    <form v-if="ligne" :id="idForm" class="ligne-form" novalidate @submit.prevent="confirmer">
      <p class="ligne-erreur" role="alert">{{ erreur }}</p>
      <!-- ENS11 : les effets AVANT la validation, tels que le serveur les applique. -->
      <p class="ligne-texte" data-test="effets-du-retrait">
        « {{ ligne.nom }} » quittera le programme de cette classe ; la matière reste dans l’école. Aucune séance ni
        aucune note n’est effacée : tant que des leçons, des séances, des évaluations, des quiz ou des discussions de
        cette classe emploient la matière, le retrait est refusé.
      </p>
    </form>
    <template #footer>
      <div class="ligne-actions">
        <button ref="annuler" type="button" class="ligne-secondaire" @click="$emit('fermer')">Annuler</button>
        <button type="submit" :form="idForm" class="ligne-principal" data-test="confirmer-retrait" :aria-disabled="occupe ? 'true' : 'false'">Retirer de cette classe</button>
      </div>
    </template>
  </Modal>
</template>

<script setup>
/**
 * #870 (recette du 22/12, ENS11) — « Retirer de cette classe » une matière du programme, en fenêtre : les effets dits
 * avant la validation (`DELETE /classes/{c}/matieres/{m}` est refusé en 409 tant que la classe emploie la matière).
 * Le focus va sur « Annuler », le geste sans effet. Émet `confirmer` et `fermer`.
 */
import { computed, nextTick, ref, useId, watch } from 'vue'
import Modal from '@/components/ui/Modal.vue'

const props = defineProps({
  ligne: { type: Object, default: null },
  erreur: { type: String, default: '' },
  occupe: { type: Boolean, default: false },
})
const emit = defineEmits(['confirmer', 'fermer'])

const idForm = `retrait-${useId().replace(/[^\w-]/g, '-')}-form`
const annuler = ref(null)
const titre = computed(() => `Retirer de cette classe : ${props.ligne?.nom ?? ''}`)

watch(() => props.ligne?.id, async (id) => {
  if (id == null) return
  await nextTick()
  annuler.value?.focus()
}, { immediate: true })

function confirmer() {
  if (!props.occupe) emit('confirmer')
}
</script>

<style scoped lang="scss">
@use '../../assets/styles/programme-ligne';
</style>

<template>
  <Modal :model-value="Boolean(ligne)" :title="titre" size="formulaire" class="programme-changement" @close="$emit('fermer')">
    <form v-if="ligne" :id="idForm" class="ligne-form" novalidate @submit.prevent="confirmer">
      <p class="ligne-erreur" role="alert">{{ erreur }}</p>
      <p class="ligne-texte" data-test="enseignant-actuel"><strong>Enseignant actuel :</strong> {{ actuel?.nom ?? 'aucun' }}</p>
      <div class="ligne-champ">
        <label :for="idChoix">Nouvel enseignant</label>
        <select :id="idChoix" v-model="choix" data-champ="nouvel-enseignant">
          <option value="" disabled>Choisir un enseignant</option>
          <option v-for="e in autres" :key="e.id" :value="e.id">{{ e.nom }}</option>
          <option v-if="actuel" :value="SANS">Sans enseignant</option>
        </select>
      </div>
      <!-- ENS10 : l'ancien et le nouveau nom, AVANT la confirmation. -->
      <p v-if="recapitulatif" class="ligne-recap" data-test="recapitulatif">{{ recapitulatif }}</p>
    </form>
    <template #footer>
      <div class="ligne-actions">
        <button type="button" class="ligne-secondaire" @click="$emit('fermer')">Annuler</button>
        <button type="submit" :form="idForm" class="ligne-principal" data-test="confirmer-changement" :aria-disabled="!recapitulatif || occupe ? 'true' : 'false'">Confirmer le changement</button>
      </div>
    </template>
  </Modal>
</template>

<script setup>
/**
 * #870 (recette du 22/12, ENS10) — « Changer d'enseignant » d'une matière de la classe, en fenêtre : l'enseignant
 * actuel, le nouveau à choisir, et la phrase qui nomme les deux AVANT la confirmation. Émet `confirmer` (l'id choisi,
 * '' pour « Sans enseignant ») et `fermer` ; l'écriture et ses refus sont ceux de la page (useProgrammeEdition).
 */
import { computed, nextTick, ref, useId, watch } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import { toId } from '@/utils/toId'

const props = defineProps({
  ligne: { type: Object, default: null },
  enseignants: { type: Array, default: () => [] },
  erreur: { type: String, default: '' },
  occupe: { type: Boolean, default: false },
})
const emit = defineEmits(['confirmer', 'fermer'])

const SANS = 'sans'
const base = `changement-${useId().replace(/[^\w-]/g, '-')}`
const idForm = `${base}-form`
const idChoix = `${base}-choix`
const choix = ref('')

const actuel = computed(() => {
  const e = props.ligne?.enseignants?.[0]
  return e ? { id: toId(e.id), nom: e.nom } : null
})
const titre = computed(() => `Changer d’enseignant : ${props.ligne?.nom ?? ''}`)
const autres = computed(() => props.enseignants.filter((e) => e.id !== actuel.value?.id))
const nouveau = computed(() => (choix.value === SANS ? null : props.enseignants.find((e) => e.id === choix.value) ?? undefined))

const recapitulatif = computed(() => {
  if (!props.ligne || nouveau.value === undefined) return ''
  const matiere = `« ${props.ligne.nom} »`
  if (nouveau.value === null) return `${actuel.value.nom} n’assurera plus ${matiere} dans cette classe, qui restera sans enseignant.`
  return actuel.value
    ? `${actuel.value.nom} sera remplacé par ${nouveau.value.nom} pour ${matiere} dans cette classe.`
    : `${nouveau.value.nom} assurera ${matiere} dans cette classe.`
})

watch(() => props.ligne?.id, async (id) => {
  choix.value = ''
  if (id == null) return
  await nextTick()
  document.getElementById(idChoix)?.focus()
}, { immediate: true })

function confirmer() {
  if (!recapitulatif.value || props.occupe) return
  emit('confirmer', choix.value === SANS ? '' : choix.value)
}
</script>

<style scoped lang="scss">
@use '../../assets/styles/programme-ligne';
</style>

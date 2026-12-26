<template>
  <Modal :model-value="Boolean(ligne)" :title="titre" size="formulaire" class="programme-coefficient" @close="$emit('fermer')">
    <form v-if="ligne" :id="idForm" class="ligne-form" novalidate @submit.prevent="confirmer">
      <p class="ligne-erreur" role="alert">{{ erreur }}</p>
      <p class="ligne-texte" data-test="coefficient-applique"><strong>Coefficient appliqué :</strong> {{ applique }}</p>
      <div class="ligne-champ">
        <label :for="idChamp">Coefficient dans cette classe</label>
        <!-- text + inputmode : un champ vide reste vide (le coefficient de la matière), jamais converti en 0. -->
        <input
          :id="idChamp"
          v-model="saisie"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          data-champ="coefficient-de-classe"
          :aria-invalid="illisible ? 'true' : 'false'"
          :aria-describedby="illisible ? `${idErreur} ${idAide}` : idAide"
        >
        <p v-if="illisible" :id="idErreur" class="ligne-erreur">{{ ERROR_MESSAGES.matiereCoefficientIllisible }}</p>
        <p :id="idAide" class="ligne-aide">De 1 à 20. Vide : le coefficient de la matière s’applique ({{ herite }}).</p>
      </div>
      <!-- L'ancien et le nouveau coefficient, AVANT l'enregistrement. -->
      <p v-if="recapitulatif" class="ligne-recap" data-test="recapitulatif">{{ recapitulatif }}</p>
    </form>
    <template #footer>
      <div class="ligne-actions">
        <button type="button" class="ligne-secondaire" @click="$emit('fermer')">Annuler</button>
        <button type="submit" :form="idForm" class="ligne-principal" data-test="confirmer-coefficient" :aria-disabled="!recapitulatif || occupe ? 'true' : 'false'">Enregistrer le coefficient</button>
      </div>
    </template>
  </Modal>
</template>

<script setup>
/**
 * #944 (conséquence de #870) — « Coefficient dans cette classe » d'une matière du programme, en fenêtre, HORS de la
 * liste (ENS12). Le coefficient de la classe (`coefficient_classe`) pondère les moyennes avant celui de la matière
 * (`coefficient`), puis le neutre 1 (lms_backend#1676) : la fenêtre dit celui qui s'applique et d'où il vient, et la
 * phrase qui nomme l'ancien et le nouveau AVANT l'enregistrement. Un champ vide rend à la classe le coefficient de la
 * matière. Émet `confirmer` (un entier de 1 à 20, ou `null`) et `fermer` ; l'écriture et ses refus sont ceux de la
 * page (useProgrammeEdition).
 */
import { computed, nextTick, ref, useId, watch } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { BORNES, entierBorne } from '@/composables/useMatiereCreation'

const props = defineProps({
  ligne: { type: Object, default: null },
  erreur: { type: String, default: '' },
  occupe: { type: Boolean, default: false },
})
const emit = defineEmits(['confirmer', 'fermer'])

const NEUTRE = 1
const base = `coefficient-${useId().replace(/[^\w-]/g, '-')}`
const idForm = `${base}-form`
const idChamp = `${base}-champ`
const idAide = `${base}-aide`
const idErreur = `${base}-erreur`
const saisie = ref('')
const essaye = ref(false)

const entier = (v) => (v === null || v === undefined || v === '' ? null : Number(v))
const deLaClasse = computed(() => entier(props.ligne?.coefficient_classe))
const deLaMatiere = computed(() => entier(props.ligne?.coefficient))
const herite = computed(() => deLaMatiere.value ?? NEUTRE)
const titre = computed(() => `Coefficient dans cette classe : ${props.ligne?.nom ?? ''}`)

const applique = computed(() => {
  // SONDE #944, a revertir : le coefficient de la classe n'est plus lu.
  if (deLaClasse.value !== null && false) return `${deLaClasse.value}, propre à cette classe`
  return deLaMatiere.value !== null ? `${herite.value}, celui de la matière` : `${NEUTRE}, la matière n’en fixe aucun`
})

/** La saisie lue : `null` (vide, le coefficient de la matière), un entier de 1 à 20, ou `undefined` (illisible). */
const voulu = computed(() => (String(saisie.value).trim() === '' ? null : entierBorne(saisie.value, BORNES.coefficient)))
const illisible = computed(() => essaye.value && voulu.value === undefined)

const recapitulatif = computed(() => {
  if (!props.ligne || voulu.value === undefined || voulu.value === deLaClasse.value) return ''
  const matiere = `« ${props.ligne.nom} »`
  if (voulu.value === null) return `${matiere} reprendra dans cette classe le coefficient de la matière (${herite.value}).`
  const ancien = deLaClasse.value !== null ? `${deLaClasse.value}` : `${herite.value} (celui de la matière)`
  return `${matiere} comptera pour ${voulu.value} dans cette classe, au lieu de ${ancien}.`
})

watch(() => props.ligne?.id, async (id) => {
  essaye.value = false
  saisie.value = deLaClasse.value === null ? '' : String(deLaClasse.value)
  if (id == null) return
  await nextTick()
  document.getElementById(idChamp)?.focus()
}, { immediate: true })

function confirmer() {
  essaye.value = true
  if (!recapitulatif.value || props.occupe) return
  emit('confirmer', voulu.value)
}
</script>

<style scoped lang="scss">
@use '../../assets/styles/programme-ligne';
</style>

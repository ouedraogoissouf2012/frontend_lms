<template>
  <Modal v-model="ouverte" :title="titre" size="formulaire">
    <form class="refus" novalidate @submit.prevent="confirmer">
      <!-- Région présente dès l'ouverture : une région ajoutée plus tard n'est pas annoncée. #779 (D3) : un refus raté
           se dit ICI, la fenêtre reste ouverte et le motif saisi est gardé. Derrière la surimpression, le bandeau de la
           page serait invisible : le refus raté deviendrait plus silencieux qu'avant. #780 (R2) : seul ce qui n'est
           d'aucun champ s'y écrit ; l'erreur du motif va SOUS le motif. -->
      <p class="refus__erreur" :class="{ 'refus__erreur--visible': erreurs.general }" role="alert">{{ erreurs.general }}</p>

      <FormGrid>
        <ChampFormulaire
          :id="ids.motif"
          class="form-grid__pleine"
          etiquette="Motif du refus"
          :regle="REGLE_DU_MOTIF"
          :compteur="compteur"
          :erreur="erreurs.motif"
        >
          <template #default="{ id, decritPar, invalide }">
            <textarea
              :id="id"
              ref="champ"
              v-model="motif"
              class="refus__motif"
              rows="5"
              :maxlength="MOTIF_REFUS.max"
              aria-required="true"
              :aria-invalid="invalide ? 'true' : 'false'"
              :aria-describedby="decritPar"
            />
          </template>
        </ChampFormulaire>
      </FormGrid>
    </form>

    <template #footer>
      <BaseButton variant="secondary" @click="ouverte = false">Annuler</BaseButton>
      <!-- aria-disabled, pas disabled : le bouton garde le focus clavier. #780 (R1) : inactif tant que le motif ne tient
           pas la règle, il renvoie à cette règle pour dire pourquoi. -->
      <BaseButton
        variant="danger"
        class="refus__confirmer"
        :aria-disabled="bloque ? 'true' : 'false'"
        :aria-describedby="motifTenu ? undefined : `${ids.motif}-regle`"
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
 * (`erreurs`, `occupee`).
 *
 * #780 (remarque n° 3 : un refus échouait en silence) : la règle du serveur est affichée avec un compteur, le bouton
 * reste inactif tant qu'elle n'est pas tenue (aucun appel ne part), et un 422 sur le motif s'affiche SOUS le motif,
 * où le focus revient. Le compte est celui du serveur (texte élagué, en caractères).
 */
import { computed, nextTick, ref, useId, watch } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ChampFormulaire from '@/components/ui/ChampFormulaire.vue'
import { MOTIF_REFUS, REGLE_DU_MOTIF, defautDuMotif } from '@/composables/useAdminSchoolRequests'
import { longueurCommeLeServeur } from '@/utils/texteCommeLeServeur'

const props = defineProps({
  show: { type: Boolean, default: false },
  /** La demande à refuser ; `null` quand la fenêtre est fermée. */
  demande: { type: Object, default: null },
  /** Les erreurs d'un refus raté : `motif` sous le motif, `general` dans l'alerte de la fenêtre. */
  erreurs: { type: Object, default: () => ({ motif: '', general: '' }) },
  /** Un refus de cette demande est en vol. */
  occupee: { type: Boolean, default: false },
})
const emit = defineEmits(['update:show', 'confirmer'])

const ouverte = computed({ get: () => props.show, set: (v) => emit('update:show', v) })
const titre = computed(() => (props.demande ? `Refuser la demande de « ${props.demande.nom_ecole} »` : 'Refuser la demande'))

// Un id utilisable en sélecteur CSS, quel que soit le préfixe de useId.
const base = `refus-${useId().replace(/[^\w-]/g, '-')}`
const ids = Object.freeze({ motif: `${base}-motif` })

const motif = ref('')
const champ = ref(null)

const motifTenu = computed(() => !defautDuMotif(motif.value))
const bloque = computed(() => props.occupee || !motifTenu.value)
const compteur = computed(() => {
  const n = longueurCommeLeServeur(motif.value)
  return `${n} caractère${n > 1 ? 's' : ''}`
})

// Une autre demande : un autre motif. La même, rouverte après un échec : le motif reste.
watch(() => props.demande?.id, () => { motif.value = '' })

// À l'ouverture, le focus va au champ du motif : c'est là que l'action continue.
watch(ouverte, async (estOuverte) => {
  if (!estOuverte) return
  await nextTick()
  champ.value?.focus()
})

// #780 (R2) : un motif refusé par le serveur — le focus revient au motif, dont l'erreur se lit avec lui.
watch(() => props.erreurs.motif, async (erreur) => {
  if (!erreur) return
  await nextTick()
  champ.value?.focus()
})

function confirmer() {
  if (bloque.value) return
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

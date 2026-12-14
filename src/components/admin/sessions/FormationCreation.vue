<template>
  <section class="creation creation-formation" aria-labelledby="formation-titre">
    <h2 id="formation-titre">1. La formation (son programme)</h2>

    <form class="creation__form" novalidate @submit.prevent="creer">
      <FormGrid>
        <ChampFormulaire id="titre" etiquette="Titre" :regle="REGLE_TITRE" :erreur="erreurs.titre">
          <template #default="{ id, decritPar, invalide }">
            <input
              :id="id"
              ref="champTitre"
              v-model="titre"
              class="creation__saisie"
              maxlength="191"
              autocomplete="off"
              :aria-describedby="decritPar"
              :aria-invalid="invalide ? 'true' : 'false'"
            >
          </template>
        </ChampFormulaire>
        <ChampFormulaire id="description" etiquette="Description" aide="Facultative." :erreur="erreurs.description">
          <template #default="{ id, decritPar, invalide }">
            <textarea
              :id="id"
              v-model="description"
              class="creation__saisie"
              maxlength="5000"
              rows="3"
              :aria-describedby="decritPar"
              :aria-invalid="invalide ? 'true' : 'false'"
            />
          </template>
        </ChampFormulaire>
      </FormGrid>

      <!-- Régions présentes DÈS le montage : une région ajoutée plus tard n'est pas toujours lue. -->
      <p class="creation__alerte" role="alert">{{ alerte }}</p>
      <div class="creation__actions">
        <!-- aria-disabled, pas disabled : le bouton garde le focus, et sa raison se lit avec lui (R1). -->
        <BaseButton
          type="submit"
          variant="primary"
          :aria-disabled="creable ? 'false' : 'true'"
          :aria-describedby="raison ? 'formation-raison' : undefined"
        >
          Créer la formation
        </BaseButton>
        <p id="formation-raison" class="creation__raison">{{ raison }}</p>
      </div>
      <p class="creation__annonce" role="status" aria-live="polite">{{ annonce }}</p>
    </form>

    <FormationsDeLEcole
      :programmes="programmes"
      :erreur="programmesErreur"
      :tronques="programmesTronques"
      :nouveau-id="nouveauId"
    />
  </section>
</template>

<script setup>
/**
 * #783 — la section 1 de l'écran « Sessions de formation » : créer une formation, et voir celles de l'école. Le succès
 * se dit ICI, avec l'étape suivante ; l'échec aussi (R2, R3). La logique vit dans useCreationDeFormation ; la page
 * relit les formations et présélectionne la nouvelle dans la section 2 (`creee`).
 */
import { nextTick, ref, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ChampFormulaire from '@/components/ui/ChampFormulaire.vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import FormationsDeLEcole from '@/components/admin/sessions/FormationsDeLEcole.vue'
import { REGLE_TITRE, useCreationDeFormation } from '@/composables/useCreationDeFormation'

defineProps({
  programmes: { type: Array, default: () => [] },
  programmesErreur: { type: String, default: '' },
  programmesTronques: { type: Boolean, default: false },
  /** La formation qui vient d'être créée, marquée « Nouvelle » dans la liste. */
  nouveauId: { type: Number, default: null },
})
const emit = defineEmits(['creee'])

const champTitre = ref(null)
const { titre, description, erreurs, alerte, annonce, raison, creable, creer } =
  useCreationDeFormation({ onCreee: (programme) => emit('creee', programme) })

// R2 : une erreur du serveur sur le titre ramène le focus au champ, où elle est lue.
watch(() => erreurs.value.titre, async (erreur) => {
  if (!erreur) return
  await nextTick()
  champTitre.value?.focus()
})
</script>

<style scoped lang="scss">
@use '../../../assets/styles/creation-section';
</style>

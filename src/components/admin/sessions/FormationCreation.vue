<template>
  <!-- #867-b : le formulaire vit dans la fenêtre « Nouvelle formation » (NouvelleFormationFenetre), qui porte le titre. -->
  <form class="creation__form creation-formation" novalidate @submit.prevent="creer">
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
      <BaseButton type="button" variant="secondary" @click="emit('annuler')">Annuler</BaseButton>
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
  </form>
</template>

<script setup>
/**
 * #783 — créer une formation ; l'échec se dit ICI (R2). La logique vit dans useCreationDeFormation.
 * #867-b (décision du user du 23/12) : le formulaire s'ouvre dans la fenêtre « Nouvelle formation », sur la liste. Un
 * succès la ferme (`creee`) : c'est la PAGE qui dit la création, avec l'étape suivante (CreationAnnoncee), relit les
 * formations et présélectionne la nouvelle dans « Nouvelle session ». « Annuler » ferme sans rien créer (`annuler`).
 */
import { nextTick, ref, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ChampFormulaire from '@/components/ui/ChampFormulaire.vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import { REGLE_TITRE, useCreationDeFormation } from '@/composables/useCreationDeFormation'

const emit = defineEmits(['creee', 'annuler'])

const champTitre = ref(null)
const { titre, description, erreurs, alerte, occupe, raison, creable, creer } =
  useCreationDeFormation({ onCreee: (programme) => emit('creee', programme) })

// #867-b : la fenêtre lit l'envoi en vol, pour ne pas se fermer avant sa réponse.
defineExpose({ occupe })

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

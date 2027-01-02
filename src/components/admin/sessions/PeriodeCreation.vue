<template>
  <!-- #867-b : le formulaire vit dans la fenêtre « Nouvelle session » (NouvelleSessionFenetre), qui porte le titre. -->
  <form class="creation__form creation-periode" novalidate @submit.prevent="soumettre">
    <!-- #606 : la formation se CHOISIT (GET /programs, lms_backend#1206). Sans liste lisible, pas de création. -->
    <ChampFormulaire id="program_id" etiquette="Formation (programme)" :erreur="erreurs.program_id">
      <template #default="{ id, decritPar, invalide }">
        <select
          :id="id"
          v-model="champs.program_id"
          class="creation__saisie"
          :disabled="!!programmesErreur"
          :aria-describedby="decritPar"
          :aria-invalid="invalide ? 'true' : 'false'"
        >
          <option value="">Choisissez une formation</option>
          <option v-for="p in programmes" :key="p.id" :value="String(p.id)">{{ libelleProgramme(p) }}</option>
        </select>
      </template>
    </ChampFormulaire>
    <p v-if="programmesErreur" class="programmes-erreur" role="alert">{{ programmesErreur }}</p>
    <p v-if="programmesTronques" class="programmes-borne">Seules les {{ PROGRAMMES_PAGES_MAX * 100 }} premières formations sont proposées.</p>

    <ChampFormulaire id="libelle" etiquette="Libellé" :aide="AIDE_LIBELLE" :regle="REGLE_LIBELLE" :erreur="erreurs.libelle">
      <template #default="{ id, decritPar, invalide }">
        <input
          :id="id"
          v-model="champs.libelle"
          class="creation__saisie"
          maxlength="191"
          autocomplete="off"
          :aria-describedby="decritPar"
          :aria-invalid="invalide ? 'true' : 'false'"
        >
      </template>
    </ChampFormulaire>

    <!-- #784 : la règle des dates, affichée une fois et lue avec chaque date. -->
    <p id="periode-regle-dates" class="creation__raison">{{ REGLE_DES_DATES }}</p>
    <FormGrid>
      <ChampFormulaire
        v-for="[cle, etiquette] in DATES_DE_PERIODE"
        :id="cle"
        :key="cle"
        :etiquette="etiquette"
        :aide="cle === 'certificate_available_at' ? AIDE_ATTESTATION : ''"
        :erreur="erreurs[cle]"
      >
        <template #default="{ id, decritPar, invalide }">
          <input
            :id="id"
            v-model="champs[cle]"
            type="date"
            class="creation__saisie"
            :min="borneMin(champs, cle) || undefined"
            :aria-describedby="`${decritPar ?? ''} periode-regle-dates`.trim()"
            :aria-invalid="invalide ? 'true' : 'false'"
          >
        </template>
      </ChampFormulaire>
    </FormGrid>

    <FormGrid>
      <ChampFormulaire id="tarif" etiquette="Tarif (FCFA)" :aide="AIDE_TARIF" :erreur="erreurs.tarif">
        <template #default="{ id, decritPar, invalide }">
          <!-- type="text" : un champ « number » rendrait « 12,5 » vide, en silence ; le défaut doit se voir. -->
          <input
            :id="id"
            v-model="champs.tarif"
            type="text"
            inputmode="numeric"
            class="creation__saisie"
            autocomplete="off"
            :aria-describedby="decritPar"
            :aria-invalid="invalide ? 'true' : 'false'"
          >
        </template>
      </ChampFormulaire>
      <ChampFormulaire id="devise" etiquette="Devise" :aide="AIDE_DEVISE" :erreur="erreurs.devise">
        <template #default="{ id, decritPar, invalide }">
          <select
            :id="id"
            v-model="champs.devise"
            class="creation__saisie"
            :aria-describedby="decritPar"
            :aria-invalid="invalide ? 'true' : 'false'"
          >
            <option v-for="d in DEVISES" :key="d.code" :value="d.code">{{ d.libelle }}</option>
          </select>
        </template>
      </ChampFormulaire>
    </FormGrid>

    <!-- Régions présentes DÈS le montage : une région ajoutée plus tard n'est pas toujours lue. -->
    <p class="creation__alerte" role="alert">{{ alerte }}</p>
    <div class="creation__actions">
      <BaseButton type="button" variant="secondary" @click="emit('annuler')">Annuler</BaseButton>
      <BaseButton
        type="submit"
        variant="primary"
        :aria-disabled="creable ? 'false' : 'true'"
        :aria-describedby="raison ? 'periode-raison' : undefined"
      >
        Créer la période
      </BaseButton>
      <p id="periode-raison" class="creation__raison">{{ raison }}</p>
    </div>
  </form>
</template>

<script setup>
/**
 * #784 — créer une période d'une formation. Chaque champ dit ce qu'il attend ; l'ordre des dates et le tarif sont jugés
 * avant l'envoi ; l'échec se dit ICI (R1, R2). La logique vit dans useCreationDePeriode.
 * #867-b (décision du user du 23/12) : le formulaire s'ouvre dans la fenêtre « Nouvelle session », sur la liste. Un
 * succès la ferme (`creee`) : c'est la PAGE qui dit la création, avec l'étape suivante et « Voir la session »
 * (CreationAnnoncee), et place la session créée en tête de sa liste. « Annuler » ferme sans rien créer (`annuler`).
 */
import { nextTick, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ChampFormulaire from '@/components/ui/ChampFormulaire.vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import { PROGRAMMES_PAGES_MAX, libelleProgramme } from '@/composables/useAdminTrainingSessions'
import { CHAMPS_DE_PERIODE, useCreationDePeriode } from '@/composables/useCreationDePeriode'
import { DATES_DE_PERIODE, REGLE_DES_DATES, borneMin } from '@/utils/ordreDesDates'
import { AIDE_TARIF, DEVISES } from '@/utils/tarifDeLaPeriode'

const AIDE_LIBELLE = 'Le nom de la période, par exemple « Année 2026-2027 ».'
const REGLE_LIBELLE = 'Obligatoire ; 191 caractères au plus.'
const AIDE_ATTESTATION = 'Date prévue pour remettre l\'attestation. Elle est enregistrée ; rien ne s\'ouvre automatiquement à cette date.'
const AIDE_DEVISE = 'Le franc CFA de votre zone ; enregistrée seulement avec un tarif.'

const props = defineProps({
  programmes: { type: Array, default: () => [] },
  programmesErreur: { type: String, default: '' },
  programmesTronques: { type: Boolean, default: false },
  /** La formation à présélectionner : celle qui vient d'être créée (#606, #783). */
  formationChoisie: { type: Number, default: null },
})
const emit = defineEmits(['creee', 'annuler'])

const { champs, erreurs, alerte, occupe, raison, creable, creer } = useCreationDePeriode({
  listeIllisible: () => !!props.programmesErreur,
  onCreee: (periode) => emit('creee', periode),
})

// #867-b : la fenêtre lit l'envoi en vol, pour ne pas se fermer avant sa réponse.
defineExpose({ occupe })

watch(() => props.formationChoisie, (id) => {
  if (id) champs.program_id = String(id)
}, { immediate: true })

// R2 : après un refus DU SERVEUR, le focus va au premier champ dont l'erreur est dite. Un clic sur le bouton inactif
// ne déplace rien : sa raison se lit avec lui (R1).
async function soumettre() {
  if (!creable.value || await creer()) return
  await nextTick()
  const fautif = CHAMPS_DE_PERIODE.find((c) => erreurs.value[c])
  if (fautif) document.getElementById(fautif)?.focus()
}
</script>

<style scoped lang="scss">
@use '../../../assets/styles/creation-section';

.programmes-erreur,
.programmes-borne {
  margin: 0;
  color: var(--text-secondary);
}

.programmes-erreur {
  color: var(--error-text);
}
</style>

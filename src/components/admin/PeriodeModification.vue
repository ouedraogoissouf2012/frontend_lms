<template>
  <div class="modif">
    <p v-if="incertaine" class="modif-incertaine">{{ ERROR_MESSAGES.periodeIncertaine }}</p>
    <!-- Région présente dès le montage : une région ajoutée plus tard n'est pas annoncée. -->
    <p class="modif-erreur" role="alert">{{ erreur }}</p>

    <form v-if="ouvert" class="modif-form" novalidate @submit.prevent="enregistrer">
      <!-- #778 : le formulaire occupe toute la largeur ; ses champs se rangent en grille. -->
      <FormGrid>
        <div class="modif-groupe">
          <label :for="`${base}-libelle`" class="modif-label">Libellé</label>
          <input
            :id="`${base}-libelle`"
            ref="premier"
            v-model="champs.libelle"
            class="modif-champ"
            type="text"
            maxlength="191"
            autocomplete="off"
            :aria-invalid="erreurDe('libelle') ? 'true' : 'false'"
            :aria-describedby="erreurDe('libelle') ? `${base}-libelle-erreur` : undefined"
          >
          <p v-if="erreurDe('libelle')" :id="`${base}-libelle-erreur`" class="modif-champ-erreur">{{ erreurDe('libelle') }}</p>
        </div>

        <!-- #784 : la règle des dates, la borne du calendrier, et le défaut sous le champ fautif, en direct. -->
        <p class="modif-regle-dates">{{ REGLE_DES_DATES }}</p>
        <div v-for="[cle, libelle] in DATES_DE_PERIODE" :key="cle" class="modif-groupe">
          <label :for="`${base}-${cle}`" class="modif-label">{{ libelle }}</label>
          <input
            :id="`${base}-${cle}`"
            v-model="champs[cle]"
            class="modif-champ"
            type="date"
            :min="borneMin(champs, cle) || undefined"
            :aria-invalid="erreurDe(cle) ? 'true' : 'false'"
            :aria-describedby="erreurDe(cle) ? `${base}-${cle}-erreur` : undefined"
          >
          <p v-if="erreurDe(cle)" :id="`${base}-${cle}-erreur`" class="modif-champ-erreur">{{ erreurDe(cle) }}</p>
        </div>
      </FormGrid>

      <div class="modif-actions">
        <!-- aria-disabled, pas disabled : le bouton cliqué garde le focus clavier. -->
        <button
          type="submit"
          class="modif-btn"
          :aria-disabled="occupe || raison ? 'true' : 'false'"
          :aria-describedby="raison ? `${base}-raison` : undefined"
        >
          Enregistrer
        </button>
        <!-- Pas « Annuler » : sur la carte, « Annuler » est la transition irréversible d'une période publiée. -->
        <button type="button" class="modif-btn" @click="fermer">Fermer sans enregistrer</button>
        <p :id="`${base}-raison`" class="modif-raison">{{ raison }}</p>
      </div>
    </form>

    <button v-else ref="bouton" type="button" class="modif-btn modif-ouvrir" @click="ouvrirFormulaire">Modifier</button>
  </div>
</template>

<script setup>
/**
 * Modifier une période sur sa carte (#658) : libellé et cinq dates. La logique vit dans
 * useModificationDePeriode ; ce composant émet `modifiee` avec la période RELUE du serveur.
 * Rendu seulement pour une période modifiable (la carte en décide, `MODIFIABLES`).
 */
import { nextTick, ref, useId } from 'vue'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import FormGrid from '@/components/ui/FormGrid.vue'
import { DATES_DE_PERIODE, useModificationDePeriode } from '@/composables/useModificationDePeriode'
import { REGLE_DES_DATES, borneMin } from '@/utils/ordreDesDates'

const props = defineProps({
  periode: { type: Object, required: true },
})

const emit = defineEmits(['modifiee'])

const base = `periode-${useId().replace(/[^\w-]/g, '-')}`
const premier = ref(null)
const bouton = ref(null)

const { ouvert, champs, erreurDe, raison, erreur, occupe, incertaine, ouvrir, annuler, enregistrer: envoyer } =
  useModificationDePeriode(() => props.periode, (relue) => emit('modifiee', relue))

async function ouvrirFormulaire() {
  ouvrir()
  await nextTick()
  premier.value?.focus()
}

async function rendreLeFocus() {
  await nextTick()
  bouton.value?.focus()
}

function fermer() {
  annuler()
  rendreLeFocus()
}

async function enregistrer() {
  if (await envoyer()) rendreLeFocus()
}
</script>

<style scoped>
.modif {
  margin: var(--spacing-sm) 0;
}

.modif-erreur,
.modif-champ-erreur {
  margin: 0;
  color: var(--color-danger, var(--text-primary));
}

.modif-incertaine {
  margin: 0;
  color: var(--text-secondary);
}

.modif-form,
.modif-groupe {
  display: grid;
  gap: var(--spacing-sm);
}

.modif-label {
  font-weight: 600;
  color: var(--text-primary);
}

.modif-champ {
  padding: var(--spacing-sm);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--card-bg);
  color: var(--text-primary);
}

.modif-regle-dates,
.modif-raison {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.modif-regle-dates {
  grid-column: 1 / -1;
}

.modif-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-md);
}

.modif-btn {
  padding: var(--spacing-sm) var(--spacing-md);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-primary);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
  cursor: pointer;
}

.modif-btn[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>

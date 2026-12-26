<template>
  <form class="programme-rattachement" novalidate @submit.prevent="rattacher">
    <p class="programme-aide">Les matières déjà au programme de la classe ne sont pas proposées.</p>
    <!-- Régions présentes dès le montage : une région ajoutée plus tard n'est pas annoncée. -->
    <p class="programme-erreur" role="alert">{{ erreur }}</p>
    <p class="programme-annonce" role="status" aria-live="polite">{{ annonce }}</p>

    <!-- #870 (ENS09) : un catalogue vide se dit, avec le chemin pour le remplir ; tout déjà au programme aussi. -->
    <p v-if="charge && !matieres.length" class="programme-aide" data-test="catalogue-vide">
      L’école n’a encore aucune matière.
      <RouterLink to="/admin/matieres">Créer une matière</RouterLink>
    </p>
    <p v-else-if="charge && matieres.length && !ajoutables.length" class="programme-aide" data-test="tout-au-programme">
      Toutes les matières de l’école sont déjà au programme de cette classe.
    </p>

    <div class="programme-champs">
      <div class="programme-champ">
        <label :for="id('matiere')">{{ ETIQUETTE_MATIERE }}</label>
        <select
          :id="id('matiere')"
          v-model="saisie.matiere"
          data-champ="matiere"
          aria-required="true"
          :aria-invalid="erreurs.matiere ? 'true' : 'false'"
          :aria-describedby="`${id('matiere')}-erreur`"
        >
          <option value="" disabled>Choisir une matière</option>
          <option v-for="m in ajoutables" :key="m.id" :value="m.id">{{ m.nom }}</option>
        </select>
        <p :id="`${id('matiere')}-erreur`" class="programme-champ-erreur">{{ erreurs.matiere }}</p>
      </div>

      <div class="programme-champ">
        <label :for="id('enseignant')">{{ ETIQUETTE_ENSEIGNANT }}</label>
        <select
          :id="id('enseignant')"
          v-model="saisie.enseignant"
          data-champ="enseignant"
          :aria-invalid="erreurs.enseignant ? 'true' : 'false'"
          :aria-describedby="`${id('enseignant')}-erreur`"
        >
          <option value="">Sans enseignant</option>
          <option v-for="e in enseignants" :key="e.id" :value="e.id">{{ e.nom }}</option>
        </select>
        <p :id="`${id('enseignant')}-erreur`" class="programme-champ-erreur">{{ erreurs.enseignant }}</p>
      </div>
    </div>

    <!-- aria-disabled, pas disabled : le bouton cliqué garde le focus clavier. #870 : la fenêtre reste ouverte après
         un ajout, pour en ajouter une autre ; « Fermer » la referme. -->
    <div class="programme-actions">
      <button type="button" class="programme-btn" data-test="fermer-ajout" @click="$emit('fermer')">Fermer</button>
      <button type="submit" class="programme-btn programme-btn--principal" :aria-disabled="occupe ? 'true' : 'false'">{{ BOUTON }}</button>
    </div>
  </form>
</template>

<script setup>
/**
 * « Ajouter des matières » (#654 ; #870, recette du 22/12, ENS09 et ENS10) : compose le programme d'une classe,
 * `POST /classes/{classe}/matieres`, dans la fenêtre ouverte par la fiche. La logique vit dans useProgrammeRattachement.
 * Les matières DÉJÀ au programme ne sont pas proposées : les rattacher de nouveau remplaçait leur enseignant sans le
 * dire ; changer d'enseignant est une action de la ligne, confirmée (ProgrammeChangement). Émet `rattachee`,
 * `incertaine` (la fiche est relue) et `fermer`. Les libellés sont recopiés par l'outil E2E (e2e/parcours-catalogue.mjs).
 */
import { computed, onMounted, useId } from 'vue'
import { RouterLink } from 'vue-router'
import { useProgrammeRattachement } from '@/composables/useProgrammeRattachement'
import { toId } from '@/utils/toId'

const props = defineProps({
  classeId: { type: Number, required: true },
  // Le programme affiché par la fiche : ses matières ne sont pas proposées.
  programme: { type: Array, default: () => [] },
})
const emit = defineEmits(['rattachee', 'incertaine', 'fermer'])

const ETIQUETTE_MATIERE = 'Matière'
const ETIQUETTE_ENSEIGNANT = 'Enseignant'
const BOUTON = 'Ajouter cette matière'

// Un id utilisable en sélecteur CSS, quel que soit le préfixe de useId.
const base = `programme-${useId().replace(/[^\w-]/g, '-')}`
const id = (nom) => `${base}-${nom}`

const { matieres, enseignants, saisie, erreurs, erreur, annonce, occupe, charge, rattacher } = useProgrammeRattachement({
  classeId: () => props.classeId,
  programme: () => props.programme,
  onRattachee: () => emit('rattachee'),
  onIncertaine: () => emit('incertaine'),
})

const ajoutables = computed(() => matieres.value.filter((m) => !props.programme.some((p) => toId(p?.id) === m.id)))

onMounted(() => document.getElementById(id('matiere'))?.focus())
</script>

<style scoped>
.programme-rattachement {
  display: grid;
  gap: var(--spacing-sm);
}

.programme-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--spacing-sm);
}

.programme-btn.programme-btn--principal {
  border: none;
  background: var(--primary-color);
  color: var(--white);
}

.programme-aide,
.programme-erreur,
.programme-annonce,
.programme-champ-erreur {
  margin: 0;
}

.programme-aide {
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.programme-erreur,
.programme-champ-erreur {
  color: var(--color-danger, var(--text-primary));
}

.programme-annonce {
  color: var(--text-primary);
}

.programme-champs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: var(--spacing-md);
}

.programme-champ {
  display: grid;
  gap: var(--spacing-sm);
  min-width: 0;
}

.programme-champ label {
  font-weight: 600;
  color: var(--text-primary);
}

.programme-champ select {
  box-sizing: border-box;
  inline-size: 100%;
  padding: var(--spacing-sm);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.programme-btn {
  padding: var(--spacing-sm) var(--spacing-md);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-primary);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
  cursor: pointer;
}

.programme-btn[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>

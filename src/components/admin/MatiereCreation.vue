<template>
  <form ref="formulaire" class="matiere-creation" novalidate @submit.prevent="creer">
    <div class="creation-entete">
      <h2>Nouvelle matière</h2>
      <button type="button" class="creation-fermer" data-test="fermer-nouvelle-matiere" @click="$emit('fermer')">Fermer</button>
    </div>
    <!-- Régions présentes dès le montage : une région ajoutée plus tard n'est pas annoncée. -->
    <p class="creation-erreur" role="alert">{{ erreur }}</p>
    <p class="creation-annonce" role="status" aria-live="polite">{{ annonce }}</p>

    <!-- #786 : Libellé et Code, puis Coefficient et Crédit, sur deux colonnes ; la Description sur toute la ligne. Au
         téléphone, une seule colonne (FormGrid suit la largeur de son conteneur). -->
    <FormGrid :colonnes="2" colonne-min="14rem">
      <ChampFormulaire
        v-for="c in CHAMPS"
        :id="id(c.nom)"
        :key="c.nom"
        :etiquette="c.etiquette"
        :aide="c.aide"
        :erreur="erreurs[c.nom]"
        :class="{ 'form-grid__pleine': c.nom === 'description' }"
      >
        <template #default="{ id: idSaisie, decritPar, invalide }">
          <textarea
            v-if="c.nom === 'description'"
            :id="idSaisie"
            v-model="saisie[c.nom]"
            :data-champ="c.nom"
            :maxlength="c.max"
            rows="3"
            :aria-invalid="invalide ? 'true' : 'false'"
            :aria-describedby="decritPar"
          />
          <SaisieEntiere
            v-else-if="c.entier"
            :id="idSaisie"
            v-model="saisie[c.nom]"
            :bornes="BORNES[c.nom]"
            :nom-accessible="c.nomAccessible"
            :data-champ="c.nom"
            :aria-invalid="invalide ? 'true' : 'false'"
            :aria-describedby="decritPar"
          />
          <input
            v-else
            :id="idSaisie"
            v-model="saisie[c.nom]"
            :data-champ="c.nom"
            type="text"
            :maxlength="c.max"
            autocomplete="off"
            :aria-required="c.exige ? 'true' : undefined"
            :aria-invalid="invalide ? 'true' : 'false'"
            :aria-describedby="decritPar"
          >
        </template>
      </ChampFormulaire>
    </FormGrid>

    <!-- aria-disabled, pas disabled : le bouton cliqué garde le focus clavier. -->
    <button type="submit" class="creation-btn" :aria-disabled="occupe ? 'true' : 'false'">{{ BOUTON }}</button>
  </form>
</template>

<script setup>
/**
 * « Nouvelle matière » (#654) : crée une matière de l'école, `POST /matieres`. La logique vit dans useMatiereCreation.
 * Émet `creee` (la matière relue du serveur) et `incertaine` (la création a pu se faire sans réponse lisible) : dans les
 * deux cas, l'écran relit sa liste. Les libellés sont recopiés par l'outil E2E (e2e/parcours-catalogue.mjs).
 *
 * #786 : ouvert en panneau par la page (AdminMatieres), il prend le focus sur « Libellé » à l'ouverture et émet `fermer`.
 * Les champs suivent l'ordre de la grille ; Coefficient et Crédit sont des entiers courts avec − et + (SaisieEntiere).
 */
import { onMounted, ref, useId } from 'vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import ChampFormulaire from '@/components/ui/ChampFormulaire.vue'
import SaisieEntiere from '@/components/admin/SaisieEntiere.vue'
import { BORNES, CHAMPS_DU_FORMULAIRE, useMatiereCreation } from '@/composables/useMatiereCreation'

const emit = defineEmits(['creee', 'incertaine', 'fermer'])

const BOUTON = 'Créer la matière'
const ORDRE = ['libelle', 'code', 'coefficient', 'credit', 'description']
const CHAMPS = ORDRE.map((nom) => CHAMPS_DU_FORMULAIRE.find((c) => c.nom === nom))

// Un id utilisable en sélecteur CSS, quel que soit le préfixe de useId.
const base = `matiere-${useId().replace(/[^\w-]/g, '-')}`
const id = (nom) => `${base}-${nom}`

const formulaire = ref(null)
onMounted(() => formulaire.value?.querySelector('[data-champ="libelle"]')?.focus())

const { saisie, erreurs, erreur, annonce, occupe, creer } = useMatiereCreation({
  onCreee: (matiere) => emit('creee', matiere),
  onIncertaine: () => emit('incertaine'),
})
</script>

<style scoped>
.matiere-creation {
  display: grid;
  gap: var(--spacing-sm);
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-lg);
}

.creation-entete {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-md);
}

.matiere-creation h2 {
  margin: 0;
  color: var(--text-primary);
}

.creation-fermer {
  padding: var(--spacing-xs) var(--spacing-md);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--text-primary);
  cursor: pointer;
}

.creation-erreur,
.creation-annonce {
  margin: 0;
}

.creation-erreur {
  color: var(--color-danger, var(--text-primary));
}

/* Le cadre seulement quand il y a un message : la région reste dans l'arbre d'accessibilité (jamais display:none). */
.creation-annonce:not(:empty) {
  padding: var(--spacing-sm) var(--spacing-md);
  border-left: 4px solid var(--color-success);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
}

.matiere-creation input,
.matiere-creation textarea {
  box-sizing: border-box;
  inline-size: 100%;
  padding: var(--spacing-sm);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.creation-btn {
  justify-self: start;
  padding: var(--spacing-sm) var(--spacing-lg);
  border-radius: var(--radius-md);
  border: none;
  background: var(--primary-color);
  color: var(--white);
  font-weight: 600;
  cursor: pointer;
}

.creation-btn[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>

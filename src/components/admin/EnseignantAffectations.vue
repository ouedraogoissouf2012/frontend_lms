<template>
  <Modal :model-value="Boolean(enseignant)" :title="titre" size="formulaire" class="affectations-fenetre" @close="$emit('fermer')">
    <form v-if="enseignant" :id="idForm" ref="formulaire" class="affectations" novalidate @submit.prevent="enregistrer">
      <p class="affectations-aide">
        Choisissez une matière, puis les classes où {{ nom }} l’enseigne ; une ligne par matière. Une matière absente du
        programme d’une classe y est ajoutée.
      </p>
      <!-- Régions présentes dès l'ouverture : une région ajoutée plus tard n'est pas annoncée. -->
      <p class="affectations-erreur" role="alert">{{ erreurChargement || erreur }}</p>
      <p class="affectations-annonce" role="status" aria-live="polite">{{ annonce }}</p>
      <p v-if="chargement" class="affectations-aide">Chargement des matières et des classes…</p>
      <template v-else>
        <fieldset v-for="ligne in lignes" :key="ligne.matiereId" class="affectation-ligne" :data-matiere="ligne.matiereId">
          <legend>{{ nomDeMatiere(ligne.matiereId) }}</legend>
          <p v-if="!classes.length && !erreurChargement" class="affectations-aide">L’école n’a encore aucune classe.</p>
          <div class="affectation-classes">
            <label v-for="c in classes" :key="c.id" class="affectation-classe">
              <input type="checkbox" :data-classe="c.id" :checked="ligne.classes.includes(c.id)" @change="basculerClasse(ligne.matiereId, c.id)">
              {{ c.nom }}
            </label>
          </div>
          <button type="button" class="affectation-retirer" @click="retirer(ligne.matiereId)">Retirer cette matière</button>
        </fieldset>
        <p v-if="!lignes.length" class="affectations-aide" data-test="aucune-affectation">Aucune affectation pour l’instant.</p>

        <div class="affectation-ajout">
          <label :for="idAjout">Ajouter une matière</label>
          <div class="affectation-ajout-saisie">
            <select :id="idAjout" v-model="matiereAAjouter" data-champ="matiere-a-ajouter">
              <option value="" disabled>{{ matieresDisponibles.length ? 'Choisir une matière' : 'Toutes les matières sont dans la liste' }}</option>
              <option v-for="m in matieresDisponibles" :key="m.id" :value="m.id">{{ m.nom }}</option>
            </select>
            <button type="button" class="affectation-retirer" data-test="ajouter-matiere" @click="ajouter">Ajouter cette matière</button>
          </div>
        </div>

        <!-- ENS05 : les associations avant validation, une par couple ; un titulaire remplacé est nommé. -->
        <section v-if="aChanger" class="affectations-apercu" data-test="apercu">
          <h4>Avant de valider</h4>
          <ul>
            <li v-for="t in apercu.ajouts" :key="`a-${t}`">Ajoutée : {{ t }}</li>
            <li v-for="t in apercu.retraits" :key="`r-${t}`">Retirée : {{ t }}</li>
          </ul>
        </section>
      </template>
    </form>

    <template #footer>
      <div class="affectations-actions">
        <button type="button" class="affectations-annuler" data-test="fermer-affectations" @click="$emit('fermer')">{{ aChanger ? 'Annuler' : 'Fermer' }}</button>
        <!-- aria-disabled, pas disabled : le bouton cliqué garde le focus clavier ; un second clic n'envoie rien. -->
        <button type="submit" :form="idForm" class="affectations-valider" data-test="valider-affectations" :aria-disabled="!aChanger || occupe ? 'true' : 'false'">{{ libelle }}</button>
      </div>
    </template>
  </Modal>
</template>

<script setup>
/**
 * #869 (recette du 22/12, ENS05 et ENS06) — « Gérer les affectations » d'un enseignant, en fenêtre. La logique vit dans
 * useEnseignantAffectations ; ici, la fenêtre : une ligne par matière avec ses classes à cocher, l'ajout d'une matière,
 * l'aperçu des changements, et le bouton qui les nomme (« Affecter les 3 matières »).
 *
 * Émet `enregistre` après tout envoi abouti ou incertain (la page relit sa liste) et `fermer`.
 */
import { computed, nextTick, ref, useId, watch } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import { useEnseignantAffectations } from '@/composables/useEnseignantAffectations'

const props = defineProps({
  enseignant: { type: Object, default: null },
  enseignants: { type: Array, default: () => [] },
})
const emit = defineEmits(['enregistre', 'fermer'])

const nom = computed(() => [props.enseignant?.nom || props.enseignant?.name, props.enseignant?.prenom].filter(Boolean).join(' '))
const titre = computed(() => `Gérer les affectations de ${nom.value}`)
const base = `affectations-${useId().replace(/[^\w-]/g, '-')}`
const idForm = `${base}-form`
const idAjout = `${base}-ajout`
const formulaire = ref(null)

const {
  classes, chargement, erreurChargement, lignes, matiereAAjouter, matieresDisponibles, aChanger, libelle, apercu, erreur,
  annonce, occupe, nomDeMatiere, charger, initialiser, ajouterMatiere, retirerMatiere, basculerClasse, enregistrer,
} = useEnseignantAffectations({
  enseignant: () => props.enseignant,
  enseignants: () => props.enseignants,
  onEnregistre: () => emit('enregistre'),
})

/** Le focus entre dans la fenêtre : la première classe à cocher, sinon le choix d'une matière. */
async function focaliser(selecteur) {
  await nextTick()
  formulaire.value?.querySelector(selecteur)?.focus()
}

// Une ouverture (ou un autre enseignant) repart de l'enseignant tel que la liste le décrit.
watch(() => props.enseignant?.id, async (id) => {
  if (id == null) return
  initialiser()
  await charger()
  focaliser(lignes.value.length ? 'input[type="checkbox"]' : '[data-champ="matiere-a-ajouter"]')
}, { immediate: true })

async function ajouter() {
  if (ajouterMatiere()) focaliser(`fieldset[data-matiere="${lignes.value.at(-1).matiereId}"] input[type="checkbox"]`)
}

function retirer(matiereId) {
  retirerMatiere(matiereId)
  focaliser('[data-champ="matiere-a-ajouter"]')
}
</script>

<style scoped>
.affectations {
  display: grid;
  gap: var(--spacing-md);
}

.affectations-aide,
.affectations-erreur,
.affectations-annonce {
  margin: 0;
}

.affectations-aide {
  color: var(--text-secondary);
}

.affectations-erreur {
  color: var(--color-danger, var(--text-primary));
}

/* Le cadre seulement quand il y a un message : la région reste dans l'arbre d'accessibilité. */
.affectations-annonce:not(:empty) {
  padding: var(--spacing-sm) var(--spacing-md);
  border-left: 4px solid var(--color-success);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
}

.affectation-ligne {
  display: grid;
  gap: var(--spacing-sm);
  margin: 0;
  padding: var(--spacing-md);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
}

.affectation-ligne legend {
  padding: 0 var(--spacing-xs);
  font-weight: 600;
  color: var(--text-primary);
}

.affectation-classes {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm) var(--spacing-lg);
}

.affectation-classe {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-xs);
  color: var(--text-primary);
  cursor: pointer;
}

.affectation-ajout {
  display: grid;
  gap: var(--spacing-xs);
  color: var(--text-primary);
  font-weight: 600;
}

.affectation-ajout-saisie {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}

.affectation-ajout select {
  flex: 1;
  padding: var(--spacing-sm);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.affectation-retirer {
  justify-self: start;
  padding: var(--spacing-xs) var(--spacing-md);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--text-primary);
  cursor: pointer;
}

.affectations-apercu {
  padding: var(--spacing-md);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.affectations-apercu h4 {
  margin: 0 0 var(--spacing-xs);
}

.affectations-apercu ul {
  margin: 0;
  padding-left: var(--spacing-lg);
}

.affectations-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--spacing-sm);
}

.affectations-annuler,
.affectations-valider {
  padding: var(--spacing-sm) var(--spacing-lg);
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
}

.affectations-annuler {
  border: 1px solid var(--border-primary);
  background: transparent;
  color: var(--text-primary);
}

.affectations-valider {
  border: none;
  background: var(--primary-color);
  color: var(--white);
}

.affectations-valider[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>

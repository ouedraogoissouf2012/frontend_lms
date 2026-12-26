<template>
  <div class="programme-gestion">
    <!-- #870 (ENS11) : le titre, son compte, et « Ajouter des matières » à côté ; puis directement le tableau. -->
    <div class="programme-entete">
      <h3 class="programme-titre">Matières ({{ programme.length }})</h3>
      <button ref="boutonAjout" type="button" class="programme-ajouter" data-test="ajouter-matieres" @click="ouvrirAjout">{{ AJOUTER }}</button>
    </div>
    <p class="programme-annonce" role="status" aria-live="polite">{{ annonce }}</p>

    <ClasseMatieresTab :matieres="programme" gerable @view-matiere="$emit('view-matiere', $event)" @changer="ouvrirChangement" @coefficient="ouvrirCoefficient" @retirer="ouvrirRetrait" />

    <Modal v-model="ajoutOuvert" title="Ajouter des matières" size="formulaire" class="programme-ajout" @close="fermerAjout">
      <ProgrammeRattachement
        v-if="ajoutOuvert"
        :classe-id="classeId"
        :programme="programme"
        @rattachee="$emit('relire')"
        @incertaine="$emit('relire')"
        @fermer="fermerAjout"
      />
    </Modal>
    <ProgrammeChangement
      :ligne="enChangement"
      :enseignants="enseignants"
      :erreur="erreur"
      :occupe="occupe"
      @confirmer="changer"
      @fermer="fermerChangement"
    />
    <ProgrammeCoefficient :ligne="enCoefficient" :erreur="erreur" :occupe="occupe" @confirmer="fixerLeCoefficient" @fermer="fermerCoefficient" />
    <ProgrammeRetrait :ligne="enRetrait" :erreur="erreur" :occupe="occupe" @confirmer="retirerLaLigne" @fermer="fermerRetrait" />
  </div>
</template>

<script setup>
/**
 * Le programme d'une classe, côté gestion, dans une école qui tient son catalogue (#654, #660 ; #870, recette du
 * 22/12, ENS09 à ENS12) : « Matières (N) » et « Ajouter des matières », puis la liste ; sur chaque ligne, « Changer
 * d'enseignant » (l'ancien et le nouveau nom avant confirmation), « Coefficient dans cette classe » (#944 : le
 * coefficient appliqué et sa source, l'ancien et le nouveau avant l'enregistrement) et « Retirer de cette classe » (les
 * effets avant validation), chacun en fenêtre. Une fenêtre fermée rend le focus au bouton qui l'a ouverte.
 *
 * Émet `relire` après toute écriture, faite ou incertaine (la fiche relit son programme), et `view-matiere`.
 */
import { nextTick, ref } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import ClasseMatieresTab from '@/components/classes/ClasseMatieresTab.vue'
import ProgrammeChangement from '@/components/classes/ProgrammeChangement.vue'
import ProgrammeCoefficient from '@/components/classes/ProgrammeCoefficient.vue'
import ProgrammeRattachement from '@/components/classes/ProgrammeRattachement.vue'
import ProgrammeRetrait from '@/components/classes/ProgrammeRetrait.vue'
import { useProgrammeEdition } from '@/composables/useProgrammeEdition'

const props = defineProps({
  classeId: { type: Number, required: true },
  programme: { type: Array, default: () => [] },
})
const emit = defineEmits(['relire', 'view-matiere'])

// Recopié par l'outil E2E (e2e/parcours-catalogue.mjs).
const AJOUTER = 'Ajouter des matières'
const ajoutOuvert = ref(false)
const enChangement = ref(null)
const enCoefficient = ref(null)
const enRetrait = ref(null)
const boutonAjout = ref(null)
let declencheur = null

const { enseignants, erreur, annonce, occupe, changerEnseignant, poserCoefficient, retirer, effacer } = useProgrammeEdition({
  classeId: () => props.classeId,
  onFait: () => emit('relire'),
  onIncertaine: () => emit('relire'),
})

function ouvrirAjout() {
  declencheur = boutonAjout.value
  ajoutOuvert.value = true
}

function ouvrir(fenetre, ligne) {
  declencheur = typeof document !== 'undefined' ? document.activeElement : null
  effacer()
  fenetre.value = ligne
}
const ouvrirChangement = (ligne) => ouvrir(enChangement, ligne)
const ouvrirCoefficient = (ligne) => ouvrir(enCoefficient, ligne)
const ouvrirRetrait = (ligne) => ouvrir(enRetrait, ligne)

async function rendreLeFocus() {
  const cible = declencheur
  declencheur = null
  await nextTick()
  if (cible?.isConnected) cible.focus()
}
function fermerAjout() {
  ajoutOuvert.value = false
  rendreLeFocus()
}
function fermerChangement() {
  enChangement.value = null
  rendreLeFocus()
}
function fermerCoefficient() {
  enCoefficient.value = null
  rendreLeFocus()
}
function fermerRetrait() {
  enRetrait.value = null
  rendreLeFocus()
}

async function changer(enseignantId) {
  if (await changerEnseignant(enChangement.value, enseignantId)) fermerChangement()
}

async function fixerLeCoefficient(coefficient) {
  if (await poserCoefficient(enCoefficient.value, coefficient)) fermerCoefficient()
}

async function retirerLaLigne() {
  if (await retirer(enRetrait.value)) fermerRetrait()
}
</script>

<style scoped>
/* Une colonne qui peut rétrécir : sans `minmax(0, 1fr)`, le tableau (défilant dans son cadre) élargissait la page au
   téléphone. */
.programme-gestion {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--spacing-md);
}

.programme-entete {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-sm);
}

.programme-titre {
  margin: 0;
  color: var(--text-primary);
  font-size: var(--font-size-lg);
  font-weight: 700;
}

.programme-ajouter {
  padding: var(--spacing-sm) var(--spacing-lg);
  border: none;
  border-radius: var(--radius-md);
  background: var(--primary-color);
  color: var(--white);
  font-weight: 600;
  cursor: pointer;
}

.programme-annonce {
  margin: 0;
  color: var(--text-primary);
}

/* Le cadre seulement quand il y a un message : la région reste dans l'arbre d'accessibilité. */
.programme-annonce:not(:empty) {
  padding: var(--spacing-sm) var(--spacing-md);
  border-left: 4px solid var(--color-success);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  font-weight: 600;
}
</style>

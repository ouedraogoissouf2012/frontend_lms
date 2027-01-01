<template>
  <div v-if="disponible" class="seance-create">
    <button type="button" class="btn-create" @click="ouvert = true">
      <i class="fa fa-plus" aria-hidden="true"></i> Nouvelle séance
    </button>

    <Modal v-model="ouvert" :title="creee ? 'Séance créée' : 'Nouvelle séance'" size="formulaire" @close="fermer">
      <!-- #794 : après la création, la suite s'enchaîne ici (activer, démarrer), au lieu de renvoyer à la liste. -->
      <SeanceCreeeSuite v-if="creee" :seance="creee" @terminee="fermer" @demarree="fermer" />
      <form v-else class="seance-create-form" novalidate @submit.prevent="soumettre">
        <p class="form-hint">Une fois la séance créée, vous pourrez activer et démarrer sa visio.</p>

        <!-- #778 : la modale occupe toute la largeur ; ses champs se rangent en grille. -->
        <FormGrid>
          <!-- #871-c (SEA06) : la classe d'abord ; « Sans classe » se choisit, rien n'est choisi d'office. -->
          <div class="form-champ">
            <label class="form-label" for="seance-classe">Classe</label>
            <select id="seance-classe" v-model="form.classeId" name="classe" class="form-input">
              <option :value="null" disabled>Choisir une classe</option>
              <option :value="SANS_CLASSE">Sans classe (aucun élève ne la verra)</option>
              <option v-for="c in classesDisponibles" :key="c.id" :value="c.id">{{ c.nom }}</option>
            </select>
            <p v-if="erreurs.classe" class="field-error">{{ erreurs.classe }}</p>
          </div>
          <div class="form-champ">
            <label class="form-label" for="seance-matiere">Matière</label>
            <select id="seance-matiere" v-model="form.matiereId" name="matiere" class="form-input">
              <option :value="null" disabled>Choisir une matière</option>
              <option v-for="m in matieresProposees" :key="m.id" :value="m.id">{{ m.nom }}</option>
            </select>
            <p v-if="erreurs.matiere" class="field-error">{{ erreurs.matiere }}</p>
          </div>
          <!-- #871 (lms_backend#1941, point 3) : la gestion choisit le responsable parmi les éligibles du couple ; un
               enseignant reste celui de la séance, sans ce champ. -->
          <div v-if="responsable.offert" class="form-champ" data-test="responsable-prevu">
            <label v-if="responsable.choisissable" class="form-label" for="seance-responsable">Enseignant responsable</label>
            <span v-else class="form-label">Enseignant responsable</span>
            <select v-if="responsable.choisissable" id="seance-responsable" v-model="responsable.choix" name="responsable" class="form-input">
              <option v-for="o in responsable.options" :key="String(o.valeur)" :value="o.valeur">{{ o.libelle }}</option>
            </select>
            <p class="form-hint" aria-live="polite">{{ responsable.texte }}</p>
            <p v-if="erreurs.responsable" class="field-error">{{ erreurs.responsable }}</p>
          </div>
          <div class="form-champ">
            <label class="form-label" for="seance-titre">Titre</label>
            <input id="seance-titre" v-model="form.titre" name="titre" type="text" class="form-input" maxlength="255" />
            <p v-if="erreurs.titre" class="field-error">{{ erreurs.titre }}</p>
          </div>
          <div class="form-champ">
            <label class="form-label" for="seance-type">Type</label>
            <select id="seance-type" v-model="form.type" name="type" class="form-input">
              <option value="">Sans type</option>
              <option v-for="t in TYPES_DE_SEANCE" :key="t.valeur" :value="t.valeur">{{ t.libelle }}</option>
            </select>
            <p v-if="erreurs.type" class="field-error">{{ erreurs.type }}</p>
          </div>
          <div class="form-champ">
            <label class="form-label" for="seance-debut">Début</label>
            <input id="seance-debut" v-model="form.debut" name="debut" type="datetime-local" class="form-input" />
            <p v-if="erreurs.date_seance" class="field-error">{{ erreurs.date_seance }}</p>
          </div>
          <div class="form-champ">
            <label class="form-label" for="seance-fin">Fin (facultative)</label>
            <input id="seance-fin" v-model="form.fin" name="fin" type="datetime-local" class="form-input" />
            <!-- #871-b (SEA07) : la fin dite à l'heure, jamais « début + 2 h ». -->
            <p class="form-hint" data-test="fin-prevue" aria-live="polite">{{ finPrevue }}</p>
            <p v-if="erreurs.fin" class="field-error">{{ erreurs.fin }}</p>
          </div>
          <!-- #913 : la séance facultative ; l'apprenant la voit marquée « Facultatif ». -->
          <div class="form-champ">
            <label class="form-case" for="seance-facultative">
              <input id="seance-facultative" v-model="form.facultative" name="facultative" type="checkbox" />
              Séance facultative
            </label>
            <p class="form-hint">Les apprenants la verront marquée « Facultatif ».</p>
            <p v-if="erreurs.facultative" class="field-error">{{ erreurs.facultative }}</p>
          </div>
        </FormGrid>

        <div v-if="erreur" class="form-error" role="alert">
          <span>{{ erreur }}</span>
          <button v-if="canRetry" type="submit" class="btn-retry" :disabled="envoi">Réessayer</button>
        </div>
        <SeanceConflits v-if="conflits.length" :conflits="conflits" :peut-forcer="peutForcer" :envoi="envoi" @forcer="soumettreQuandMeme" />

        <div class="form-actions">
          <button type="button" class="btn-secondary" @click="fermer">Annuler</button>
          <button type="submit" class="btn-primary" :disabled="envoi">{{ envoi ? 'Création…' : 'Créer la séance' }}</button>
        </div>
      </form>
    </Modal>
  </div>
</template>

<script setup>
/**
 * « Nouvelle séance » : le bouton et son dialogue, UNIQUES, montés sur les trois écrans de séances
 * (enseignant, coordinateur, gestion). Logique dans `useSeanceCreate` ; caché sans catalogue local
 * (D3). L'écran passe son catalogue s'il l'a déjà (`matieres`), sinon il est lu ici.
 *
 * #794 : une création réussie ne ferme plus le dialogue ; il passe à l'étape « Séance créée » (`SeanceCreeeSuite`).
 * `created` (la séance) part au retour à la liste, quelle qu'en soit la voie (« Terminer », la salle ouverte, ou la
 * fenêtre fermée : la séance existe). L'écran recharge alors sa liste, dont le cache a été purgé, et la met en évidence.
 */
import { ref, toRef, computed, onMounted } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import SeanceConflits from '@/components/seances/SeanceConflits.vue'
import SeanceCreeeSuite from '@/components/seances/SeanceCreeeSuite.vue'
import { useSeanceCreate } from '@/composables/useSeanceCreate'
import { texteFinPrevue } from '@/utils/finPrevue'
import { TYPES_DE_SEANCE } from '@/constants/typesDeSeance'
import { SANS_CLASSE } from '@/utils/seanceForm'

const props = defineProps({
  matieres: { type: Array, default: null }
})
const emit = defineEmits(['created'])

const ouvert = ref(false)
// #794 : la séance créée, tant que l'étape « Séance créée » est affichée.
const creee = ref(null)
const {
  disponible, matieresProposees, classesDisponibles, form, erreurs, erreur, canRetry, envoi, conflits, peutForcer,
  responsable, chargerCatalogue, creer, creerQuandMeme, reinitialiser,
} = useSeanceCreate(props.matieres !== null ? { matieres: toRef(props, 'matieres') } : {})

const finPrevue = computed(() => texteFinPrevue(form))

onMounted(chargerCatalogue)

function fermer() {
  const seance = creee.value
  ouvert.value = false
  creee.value = null
  reinitialiser()
  if (seance) emit('created', seance)
}

function terminer(seance) {
  if (seance) creee.value = seance
}

async function soumettre() {
  terminer(await creer())
}

async function soumettreQuandMeme() {
  terminer(await creerQuandMeme())
}
</script>

<style scoped>
.seance-create {
  margin-top: 1rem;
}

.btn-create,
.btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 1.1rem;
  border: none;
  border-radius: 0.5rem;
  background: var(--primary-color);
  color: var(--white);
  font-weight: 600;
  cursor: pointer;
}

.btn-primary:disabled,
.btn-retry:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-secondary,
.btn-retry {
  padding: 0.6rem 1.1rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: transparent;
  color: var(--text-primary);
  cursor: pointer;
}

.seance-create-form {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.form-label {
  margin-top: 0.6rem;
  font-weight: 600;
  color: var(--text-primary);
}

.form-input {
  padding: 0.55rem 0.75rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: var(--bg-primary);
  color: var(--text-primary);
}

.form-hint {
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.field-error,
.form-error {
  font-size: 0.85rem;
  color: var(--color-danger);
}

.form-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: 0.75rem;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 1rem;
}

/* #778 : une cellule de la grille empile son libellé, son champ et ses messages. */
.form-champ {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
}

/* #913 : la case et son libellé, sur une ligne. */
.form-case {
  display: flex;
  align-items: center;
  gap: var(--spacing-xs);
  margin-top: 0.6rem;
  font-weight: 600;
  color: var(--text-primary);
  cursor: pointer;
}
</style>

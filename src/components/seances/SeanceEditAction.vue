<template>
  <div v-if="seance.can_be_edited === true" class="seance-edit">
    <button type="button" class="btn-edit" @click="ouvrirFenetre">
      <i class="fa fa-pencil" aria-hidden="true"></i> Modifier
    </button>

    <Modal v-model="ouvert" title="Modifier la séance" size="formulaire" @close="fermer">
      <form class="seance-edit-form" novalidate @submit.prevent="soumettre">
        <!-- #778 : la modale occupe toute la largeur ; ses champs se rangent en grille. -->
        <FormGrid>
          <div class="form-champ">
            <p class="form-label">Matière</p>
            <p class="form-static">{{ matiereNom }}</p>
          </div>
          <div class="form-champ">
            <label class="form-label" :for="`seance-edit-classe-${seance.id}`">Classe</label>
            <select :id="`seance-edit-classe-${seance.id}`" v-model="form.classeId" name="classe" class="form-input">
              <option :value="null">Sans classe (aucun élève ne la verra)</option>
              <option v-for="c in classesDisponibles" :key="c.id" :value="c.id">{{ c.nom }}</option>
            </select>
            <p v-if="erreurs.classe" class="field-error">{{ erreurs.classe }}</p>
          </div>
          <!-- #871 (lms_backend#1941, point 3) : la gestion choisit le responsable parmi les éligibles du couple ; un
               enseignant reste celui de la séance, sans ce champ. -->
          <div v-if="responsable.offert" class="form-champ" data-test="responsable-prevu">
            <label v-if="responsable.choisissable" class="form-label" :for="`seance-edit-responsable-${seance.id}`">Enseignant responsable</label>
            <span v-else class="form-label">Enseignant responsable</span>
            <select v-if="responsable.choisissable" :id="`seance-edit-responsable-${seance.id}`" v-model="responsable.choix" name="responsable" class="form-input">
              <option v-for="o in responsable.options" :key="String(o.valeur)" :value="o.valeur">{{ o.libelle }}</option>
            </select>
            <p class="form-hint" aria-live="polite">{{ responsable.texte }}</p>
            <p v-if="erreurs.responsable" class="field-error">{{ erreurs.responsable }}</p>
          </div>
          <div class="form-champ">
            <label class="form-label" :for="`seance-edit-titre-${seance.id}`">Titre</label>
            <input :id="`seance-edit-titre-${seance.id}`" v-model="form.titre" name="titre" type="text" class="form-input" maxlength="255" />
            <p v-if="erreurs.titre" class="field-error">{{ erreurs.titre }}</p>
          </div>
          <div class="form-champ">
            <label class="form-label" :for="`seance-edit-type-${seance.id}`">Type</label>
            <select :id="`seance-edit-type-${seance.id}`" v-model="form.type" name="type" class="form-input">
              <option value="">Sans type</option>
              <option v-for="t in TYPES_DE_SEANCE" :key="t.valeur" :value="t.valeur">{{ t.libelle }}</option>
            </select>
            <p v-if="erreurs.type" class="field-error">{{ erreurs.type }}</p>
          </div>
          <div class="form-champ">
            <label class="form-label" :for="`seance-edit-debut-${seance.id}`">Début</label>
            <input :id="`seance-edit-debut-${seance.id}`" v-model="form.debut" name="debut" type="datetime-local" class="form-input" />
            <p v-if="erreurs.date_seance" class="field-error">{{ erreurs.date_seance }}</p>
          </div>
          <div class="form-champ">
            <label class="form-label" :for="`seance-edit-fin-${seance.id}`">Fin (facultative)</label>
            <input :id="`seance-edit-fin-${seance.id}`" v-model="form.fin" name="fin" type="datetime-local" class="form-input" />
            <!-- #871-b (SEA07) : la fin dite à l'heure, jamais « début + 2 h ». -->
            <p class="form-hint" data-test="fin-prevue" aria-live="polite">{{ finPrevue }}</p>
            <p v-if="erreurs.fin" class="field-error">{{ erreurs.fin }}</p>
          </div>
          <!-- #913 : la séance facultative ; l'apprenant la voit marquée « Facultatif ». -->
          <div class="form-champ">
            <label class="form-case" :for="`seance-edit-facultative-${seance.id}`">
              <input :id="`seance-edit-facultative-${seance.id}`" v-model="form.facultative" name="facultative" type="checkbox" />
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
        <SeanceConflits
          v-if="conflits.length" :conflits="conflits" :peut-forcer="peutForcer" :envoi="envoi"
          libelle-forcer="Enregistrer quand même" @forcer="soumettreQuandMeme"
        />

        <div class="form-actions">
          <button type="button" class="btn-secondary" @click="fermer">Annuler</button>
          <button type="submit" class="btn-primary" :disabled="envoi">{{ envoi ? 'Enregistrement…' : 'Enregistrer' }}</button>
        </div>
      </form>
    </Modal>
  </div>
</template>

<script setup>
/**
 * « Modifier » une séance locale (lms_backend#1121) : le bouton et sa fenêtre, montés sur les trois cartes de
 * séances (enseignant, coordinateur, gestion). Le bouton suit UNIQUEMENT `can_be_edited === true`, calculé par le
 * serveur pour le compte qui lit (faux pour toute séance que l'école ne gère pas elle-même) : ni le rôle, ni le
 * catalogue, ni la date. La présentation ne connaît pas le mode de l'école (garde OCP).
 * Logique dans `useSeanceEdit`. Émet `updated` (la séance relue) : l'écran recharge sa liste, dont le cache a été
 * purgé.
 */
import { ref, toRef, computed } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import SeanceConflits from '@/components/seances/SeanceConflits.vue'
import { useSeanceEdit } from '@/composables/useSeanceEdit'
import { TYPES_DE_SEANCE } from '@/constants/typesDeSeance'
import { texteFinPrevue } from '@/utils/finPrevue'

const props = defineProps({
  seance: { type: Object, required: true }
})
const emit = defineEmits(['updated'])

const ouvert = ref(false)
const {
  form, erreurs, erreur, canRetry, envoi, conflits, peutForcer, matiereNom, classesDisponibles, responsable,
  ouvrir, modifier, modifierQuandMeme,
} = useSeanceEdit(toRef(props, 'seance'))
const finPrevue = computed(() => texteFinPrevue(form))

async function ouvrirFenetre() {
  ouvert.value = true
  await ouvrir()
}

function fermer() {
  ouvert.value = false
}

function terminer(relue) {
  if (relue) {
    ouvert.value = false
    emit('updated', relue)
  }
}

async function soumettre() {
  terminer(await modifier())
}

async function soumettreQuandMeme() {
  terminer(await modifierQuandMeme())
}
</script>

<style scoped>
.seance-edit {
  display: inline-flex;
}

.btn-edit,
.btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 0.5rem;
  background: var(--primary-color);
  color: var(--white);
  font-weight: 600;
  cursor: pointer;
}

.btn-edit {
  background: var(--bg-secondary);
  color: var(--text-primary);
  border: 1px solid var(--border-primary);
}

.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.seance-edit-form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-label {
  font-weight: 600;
  color: var(--text-primary);
}

.form-static {
  color: var(--text-secondary);
}

.form-input {
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: var(--input-bg);
  color: var(--text-primary);
}

.form-hint {
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.field-error,
.form-error {
  color: var(--color-danger);
  font-size: 0.9rem;
}

.form-error {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.btn-secondary,
.btn-retry {
  padding: 0.5rem 1rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: var(--bg-secondary);
  color: var(--text-primary);
  cursor: pointer;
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

<template>
  <div v-if="seance.can_take_attendance === true" class="seance-appel">
    <button type="button" class="btn-appel" @click="ouvrirFenetre">
      <i class="fa fa-check-square-o" aria-hidden="true"></i> Faire l’appel
    </button>

    <Modal v-model="ouvert" title="Appel de la séance" size="formulaire">
      <!-- #335 : le code d'émargement de la séance, sous la même capacité que l'appel. -->
      <SeanceCodeEmargement v-if="ouvert" :seance="seance" />

      <p v-if="chargement" class="appel-etat">Chargement de la classe…</p>
      <p v-else-if="!eleves.length && !erreur" class="appel-etat">Aucun élève actif dans la classe de cette séance.</p>

      <!-- #778 : un vrai formulaire (soumis par le pied de la fenêtre), pour que la garde de largeur le couvre. -->
      <form v-if="!chargement && eleves.length" :id="idFormulaire" class="appel-formulaire" @submit.prevent="soumettre">
        <p v-if="seuil !== null" class="appel-seuil">Seuil de présence de l’école : {{ seuil }} %</p>

        <table class="appel-table">
          <thead>
            <tr>
              <th scope="col">Élève</th>
              <th scope="col">Visio</th>
              <th scope="col">Présence</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="eleve in eleves" :key="eleve.user_id">
              <td class="appel-nom">{{ eleve.nom }}</td>
              <td class="appel-visio">
                {{ connexionVisio(eleve).statut }}
                <span v-if="connexionVisio(eleve).temps" class="appel-temps">{{ connexionVisio(eleve).temps }}</span>
              </td>
              <td class="appel-marque">
                <select v-model="marques[eleve.user_id]" :name="`marque-${eleve.user_id}`" class="form-input" :aria-label="`Présence de ${eleve.nom}`">
                  <option :value="null">À marquer</option>
                  <option v-for="m in MARQUES_DE_PRESENCE" :key="m.valeur" :value="m.valeur">{{ m.libelle }}</option>
                </select>
                <span v-if="origineDeLaMarque(eleve, marques[eleve.user_id])" class="appel-origine">
                  {{ origineDeLaMarque(eleve, marques[eleve.user_id]) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </form>

      <div v-if="erreur" class="form-error" role="alert">{{ erreur }}</div>

      <template #footer>
        <button type="button" class="btn-secondary" @click="ouvert = false">Fermer</button>
        <button type="submit" :form="idFormulaire" class="btn-primary" :disabled="envoi || chargement || !eleves.length">
          {{ envoi ? 'Enregistrement…' : prerempli ? 'Tout valider' : 'Enregistrer l’appel' }}
        </button>
      </template>
    </Modal>
  </div>
</template>

<script setup>
/**
 * « Faire l'appel » (lms_backend#1649, #719) : le bouton et sa fenêtre, montés sur les trois cartes de séances
 * (enseignant, coordinateur, gestion). Le bouton suit UNIQUEMENT `can_take_attendance === true`, calculé par le serveur
 * pour le compte qui lit (l'auteur ou la gestion, séance commencée ; jamais quand l'appel se fait hors du LMS) : ni le
 * rôle, ni la date, ni la source de l'école. Logique dans `useSeanceAppel`. Émet `saved` (l'appel relu).
 *
 * #797 : à côté de la visio, le temps calculé (« 42 min sur 60, 70 % ») ; sous la marque, d'où elle vient (calculée,
 * corrigée à la main, enregistrée). Le seuil de l'école est rappelé ; le bouton dit « Tout valider » quand des marques
 * arrivent pré-remplies. Un élève jamais connecté n'a qu'une mention, « Jamais connecté ». Règles dans
 * `utils/presenceCalculee`.
 *
 * La fenêtre occupe toute la largeur (`formulaire`, règle de #778) et l'appel est un vrai <form>, soumis par le pied :
 * la garde de largeur le couvre. Au téléphone, chaque élève s'empile (nom et visio à gauche, marque à droite) : la
 * marque reste dans la fenêtre, sans défilement horizontal.
 */
import { computed, ref, toRef } from 'vue'
import Modal from '@/components/ui/Modal.vue'
import SeanceCodeEmargement from '@/components/seances/SeanceCodeEmargement.vue'
import { useSeanceAppel } from '@/composables/useSeanceAppel'
import { MARQUES_DE_PRESENCE } from '@/constants/presences'
import { connexionVisio, origineDeLaMarque } from '@/utils/presenceCalculee'

const props = defineProps({
  seance: { type: Object, required: true },
})
const emit = defineEmits(['saved'])

const ouvert = ref(false)
const idFormulaire = computed(() => `appel-seance-${props.seance.id}`)
const { eleves, marques, seuil, prerempli, chargement, envoi, erreur, charger, enregistrer } = useSeanceAppel(toRef(props, 'seance'))

async function ouvrirFenetre() {
  ouvert.value = true
  await charger()
}

async function soumettre() {
  if (await enregistrer()) emit('saved', eleves.value)
}
</script>

<style scoped>
.seance-appel {
  display: inline-block;
}

.btn-appel,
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

.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-secondary {
  padding: 0.5rem 1rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: transparent;
  color: var(--text-primary);
  cursor: pointer;
}

.appel-etat {
  color: var(--text-secondary);
}

.appel-table {
  width: 100%;
  border-collapse: collapse;
}

.appel-table th,
.appel-table td {
  padding: 0.5rem;
  border-bottom: 1px solid var(--border-primary);
  color: var(--text-primary);
  text-align: left;
}

.appel-visio {
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.appel-temps,
.appel-origine {
  display: block;
  color: var(--text-secondary);
  font-size: 0.8125rem;
}

.appel-seuil {
  margin: 0 0 0.75rem;
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.form-input {
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: var(--bg-primary);
  color: var(--text-primary);
}

/* Au téléphone, chaque élève s'empile : nom et visio à gauche, marque à droite, sans défilement horizontal. Les
   en-têtes sont masqués à l'œil seulement : le select garde son nom accessible (« Présence de … »).
   La feuille globale mobile/_tables.css impose `table { min-width: 600px !important }` sous 768 px : sans la levée
   ci-dessous, le tableau garde 600 px et la marque sort de la fenêtre (E2E 49177896386, mesuré au rendu). Le
   `!important` répond au sien ; la classe du tableau, plus précise que `table`, l'emporte. */
@media (max-width: 640px) {
  .appel-table {
    min-width: 0 !important;
  }

  .appel-table thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  .appel-table tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 0.75rem;
    align-items: center;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--border-primary);
  }

  .appel-table td {
    padding: 0.125rem 0;
    border-bottom: none;
  }

  .appel-table .appel-nom {
    grid-column: 1;
    grid-row: 1;
    font-weight: 600;
  }

  .appel-table .appel-visio {
    grid-column: 1;
    grid-row: 2;
  }

  .appel-table .appel-marque {
    grid-column: 2;
    grid-row: 1 / span 2;
  }
}

.form-error {
  margin-top: 0.75rem;
  font-size: 0.875rem;
  color: var(--color-danger);
}
</style>

<template>
  <div v-if="reservee || lignes.length || absents" class="fiche-chiffres" data-test="fiche-chiffres-ligne">
    <p v-if="reservee" class="chiffres-reserves" data-test="fiche-chiffres-reserves">
      <i class="fa fa-lock" aria-hidden="true"></i> {{ MENTION_RESERVEE }}
    </p>
    <p v-for="l in lignes" :key="l.cle" class="chiffres-ligne" data-test="fiche-chiffre" :data-chiffre="l.cle">
      <i :class="['fa', ICONES[l.cle]]" aria-hidden="true"></i> {{ l.texte }}
    </p>
    <details v-if="absents && absents.length" class="chiffres-absents" data-test="fiche-absents">
      <summary>{{ titreDesAbsents(element) }}</summary>
      <ul>
        <li v-for="a in absents" :key="a.id" data-test="fiche-absent">
          <span class="absent-nom">{{ a.nom }}<span v-if="a.justifiee" class="absent-justifiee"> · absence justifiée</span></span>
          <span v-if="a.ouverture" class="absent-ouverture" :class="{ 'absent-ouverture--ouvert': a.ouvert }">{{ a.ouverture }}</span>
        </li>
      </ul>
    </details>
  </div>
</template>

<script setup>
/**
 * #913 (F5a) : les chiffres d'une ligne du programme, pour le personnel (`ficheDeClasseChiffres`) : présents,
 * connectés, « ouvert par », rappels, copies ; la liste des absents, à déplier ; sur la ligne d'un collègue lue par
 * l'enseignant, la seule mention que ses chiffres lui sont réservés.
 */
import { computed } from 'vue'
import {
  MENTION_RESERVEE, absentsDeLaSeance, chiffresDEvaluation, chiffresDeSeance, reserveeAuCollegue, titreDesAbsents,
} from '@/utils/ficheDeClasseChiffres'

const props = defineProps({
  element: { type: Object, required: true },
  fuseau: { type: String, required: true },
  lecteur: { type: String, required: true },
})

const ICONES = Object.freeze({
  connectes: 'fa-video-camera', presents: 'fa-users', ouverture: 'fa-play', rappels: 'fa-bell',
  rendus: 'fa-file-text-o', a_corriger: 'fa-pencil', moyenne: 'fa-bar-chart',
})

const seance = computed(() => props.element.genre === 'seance')
const reservee = computed(() => reserveeAuCollegue(props.element, props.lecteur))
const lignes = computed(() => (seance.value ? chiffresDeSeance(props.element, props.fuseau) : chiffresDEvaluation(props.element)))
const absents = computed(() => (seance.value ? absentsDeLaSeance(props.element, props.fuseau) : null))
</script>

<style scoped>
.fiche-chiffres {
  display: grid;
  gap: 0.2rem;
  margin-top: 0.3rem;
}

.chiffres-ligne,
.chiffres-reserves {
  display: flex;
  align-items: flex-start;
  gap: 0.4rem;
  margin: 0;
  font-size: 0.78rem;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.chiffres-ligne .fa,
.chiffres-reserves .fa {
  margin-top: 0.2rem;
  color: var(--text-tertiary);
}

.chiffres-reserves {
  color: var(--text-tertiary);
  font-style: italic;
}

.chiffres-absents {
  margin-top: 0.3rem;
  font-size: 0.8rem;
}

.chiffres-absents summary {
  width: fit-content;
  cursor: pointer;
  font-weight: 600;
  color: var(--primary-color);
}

.chiffres-absents summary:focus-visible {
  outline: 2px solid var(--border-focus);
  outline-offset: 2px;
}

.chiffres-absents ul {
  display: grid;
  gap: 0.25rem;
  margin: 0.4rem 0 0;
  padding: 0.5rem 0.65rem;
  list-style: none;
  background: var(--bg-secondary);
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
}

.chiffres-absents li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.15rem 0.75rem;
  color: var(--text-primary);
}

.absent-justifiee,
.absent-ouverture {
  color: var(--text-tertiary);
}

.absent-ouverture--ouvert {
  color: var(--success-text);
  font-weight: 600;
}
</style>

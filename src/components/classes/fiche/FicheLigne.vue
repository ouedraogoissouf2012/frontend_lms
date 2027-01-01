<template>
  <li class="fiche-ligne" data-test="fiche-ligne" :data-genre="element.genre">
    <div class="ligne-date" :class="{ 'ligne-date--jour': date.jour === aujourdhui }" aria-hidden="true">
      <span class="ligne-date-semaine">{{ date.semaine }}</span>
      <span class="ligne-date-quantieme">{{ date.quantieme }}</span>
    </div>
    <div class="ligne-heure">
      {{ heure }} <small>{{ decalage }}</small>
    </div>
    <div class="ligne-corps">
      <div class="ligne-etiquettes">
        <span class="ligne-format" :class="{ 'ligne-format--visio': seance && element.visio }">
          <i :class="['fa', seance ? 'fa-video-camera' : 'fa-pencil']" aria-hidden="true"></i>
          {{ format }}
        </span>
        <span v-if="seance && element.facultative" class="ligne-facultatif" data-test="fiche-facultatif">Facultatif</span>
      </div>
      <div class="ligne-titre" data-test="fiche-ligne-titre">{{ titre }}</div>
      <div v-if="meta" class="ligne-meta">{{ meta }}</div>
      <div v-if="detail" class="ligne-detail"><i class="fa fa-clock-o" aria-hidden="true"></i> {{ detail }}</div>
      <div v-if="raison" class="ligne-detail" data-test="fiche-raison"><i class="fa fa-lock" aria-hidden="true"></i> {{ raison }}</div>
      <FicheChiffres v-if="personnel" :element="element" :fuseau="fuseau" :lecteur="lecteur" />
    </div>
    <div class="ligne-statuts" data-test="fiche-ligne-statuts">
      <FichePuces :puces="puces" />
    </div>
    <div class="ligne-geste">
      <button
        v-if="geste?.genre === 'commencer'"
        type="button"
        class="fiche-bouton fiche-bouton--accent"
        data-geste="commencer"
        @click="startEvaluation(element)"
      >{{ geste.texte }}</button>
      <router-link
        v-else-if="geste"
        :to="geste.to"
        class="fiche-bouton"
        :class="geste.accent ? 'fiche-bouton--accent' : 'fiche-bouton--discret'"
        :data-geste="geste.genre"
      >
        <i v-if="geste.genre === 'rejoindre'" class="fa fa-video-camera" aria-hidden="true"></i>
        <i v-else-if="geste.genre === 'enregistrement'" class="fa fa-play" aria-hidden="true"></i>
        {{ geste.texte }}
      </router-link>
    </div>
  </li>
</template>

<script setup>
/**
 * #913 (F3) : une ligne du programme, séance ou évaluation, telle que le serveur la dit (lms_backend#1975) : la date
 * et l'heure dans le fuseau de l'école, le titre, la matière et l'enseignant, les puces d'état, et le geste.
 * #913 (F5a) : lue par le personnel (`lecteur` formateur ou gestion), elle porte ses chiffres (lms_backend#1983) et
 * les gestes du personnel, jamais ceux de l'apprenant (ses pages lui sont réservées).
 */
import { computed } from 'vue'
import FichePuces from './FichePuces.vue'
import FicheChiffres from './FicheChiffres.vue'
import { caseDeDate, decalageDuFuseau, heureDansLeFuseau, jourCourt, jourDansLeFuseau } from '@/utils/ficheDeClasseTemps'
import { gesteDEvaluation, gesteDeSeance, pucesDEvaluation, pucesDeSeance, raisonDuMasquage } from '@/utils/ficheDeClasseStatuts'
import { duree } from '@/utils/ficheDeClasseSemaines'
import { gesteDuPersonnel } from '@/utils/ficheDeClasseChiffres'
import { useStartEvaluation } from '@/composables/useStartEvaluation'

const props = defineProps({
  element: { type: Object, required: true },
  fuseau: { type: String, required: true },
  aujourdhui: { type: String, default: null },
  lecteur: { type: String, default: 'apprenant' },
})

const personnel = computed(() => props.lecteur !== 'apprenant')

const seance = computed(() => props.element.genre === 'seance')
const date = computed(() => caseDeDate(props.element.instant, props.fuseau))
const decalage = computed(() => decalageDuFuseau(props.fuseau, props.element.instant))

const heure = computed(() => {
  const e = props.element
  if (!seance.value) return `dès ${heureDansLeFuseau(e.ouverture, props.fuseau)}`
  const fin = heureDansLeFuseau(e.fin, props.fuseau)
  return `${heureDansLeFuseau(e.debut, props.fuseau)} – ${e.fin_estimee ? `env. ${fin}` : fin}`
})

const format = computed(() => {
  const e = props.element
  if (seance.value) return e.visio ? 'Séance en visio' : 'Séance'
  return e.en_ligne ? 'Évaluation en ligne' : 'Évaluation sur papier'
})

const titre = computed(() => {
  const e = props.element
  if (e.titre) return e.titre
  if (!seance.value) return 'Évaluation'
  return e.matiere ? `Séance de ${e.matiere}` : 'Séance'
})

const meta = computed(() => [props.element.matiere, props.element.enseignant].filter(Boolean).join(' · '))

const detail = computed(() => {
  const e = props.element
  if (seance.value) return e.fin_estimee ? 'Fin non précisée : durée estimée à 2 h.' : null
  const parties = []
  if (Number.isInteger(e.duree_minutes)) parties.push(duree(e.duree_minutes))
  if (typeof e.coefficient === 'number') parties.push(`coefficient ${String(e.coefficient).replace('.', ',')}`)
  if (e.fin) parties.push(`jusqu’au ${jourCourt(jourDansLeFuseau(e.fin, props.fuseau))} à ${heureDansLeFuseau(e.fin, props.fuseau)}`)
  return parties.join(' · ') || null
})

const raison = computed(() => (seance.value ? raisonDuMasquage(props.element) : null))
const puces = computed(() => (seance.value ? pucesDeSeance(props.element) : pucesDEvaluation(props.element)))
const geste = computed(() => {
  if (personnel.value) return gesteDuPersonnel(props.element, props.lecteur)
  return seance.value ? gesteDeSeance(props.element) : gesteDEvaluation(props.element)
})
// « Commencer » : la seule porte de démarrage d'une évaluation (copie créée par le serveur, motif d'un refus dit).
const { startEvaluation } = useStartEvaluation()
</script>

<style scoped>
.fiche-ligne {
  display: grid;
  grid-template-columns: 3rem 7rem minmax(0, 1fr) 14rem 11rem;
  grid-template-areas: "date heure corps statuts geste";
  gap: 0.375rem 0.875rem;
  align-items: center;
  padding: 0.75rem 1rem;
}

.fiche-ligne + .fiche-ligne {
  border-top: 1px solid var(--border-primary);
}

.ligne-date {
  grid-area: date;
  align-self: start;
  width: 3rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  overflow: hidden;
  text-align: center;
  background: var(--bg-primary);
}

.ligne-date-semaine {
  display: block;
  padding: 0.125rem 0;
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.ligne-date-quantieme {
  display: block;
  padding: 0.0625rem 0 0.1875rem;
  color: var(--text-primary);
  font-size: 1.0625rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.ligne-date--jour { border-color: var(--primary-color); }
.ligne-date--jour .ligne-date-semaine { background: var(--primary-color); color: var(--btn-primary-text); }

.ligne-heure {
  grid-area: heure;
  align-self: start;
  padding-top: 0.2rem;
  color: var(--text-primary);
  font-size: 0.8125rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.ligne-heure small {
  display: block;
  color: var(--text-tertiary);
  font-size: 0.6875rem;
  font-weight: 500;
}

.ligne-corps { grid-area: corps; min-width: 0; display: grid; gap: 0.125rem; }
.ligne-etiquettes { display: flex; flex-wrap: wrap; gap: 0.375rem; align-items: center; }

.ligne-format {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: var(--text-tertiary);
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.ligne-format--visio { color: var(--primary-color); }

.ligne-facultatif {
  padding: 0 0.45rem;
  border: 1px dashed var(--border-secondary);
  border-radius: 999px;
  color: var(--text-secondary);
  font-size: 0.6875rem;
  font-weight: 600;
}

.ligne-titre { color: var(--text-primary); font-size: 0.875rem; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.ligne-meta { color: var(--text-tertiary); font-size: 0.8125rem; }
.ligne-detail { display: flex; gap: 0.375rem; align-items: baseline; margin-top: 0.2rem; color: var(--text-secondary); font-size: 0.75rem; }
.ligne-statuts { grid-area: statuts; min-width: 0; }
.ligne-geste { grid-area: geste; display: flex; justify-content: flex-end; }

.fiche-bouton {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 2.25rem;
  padding: 0.4rem 0.8rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border-primary);
  font-size: 0.8125rem;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}

.fiche-bouton--accent { background: var(--btn-primary-bg); color: var(--btn-primary-text); border-color: transparent; }
.fiche-bouton--discret { background: var(--btn-secondary-bg); color: var(--btn-secondary-text); }
.fiche-bouton { cursor: pointer; font-family: inherit; }
.fiche-bouton:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }

@container programme (max-width: 60rem) {
  .fiche-ligne {
    grid-template-columns: 3rem minmax(0, 1fr) 14rem;
    grid-template-areas: "date heure statuts" "date corps statuts" "date corps geste";
  }

  .ligne-geste { justify-content: flex-start; align-self: end; }
}

@container programme (max-width: 40rem) {
  .fiche-ligne {
    grid-template-columns: 2.75rem minmax(0, 1fr);
    grid-template-areas: "date heure" "date corps" "date statuts" "geste geste";
    gap: 0.25rem 0.75rem;
    padding: 0.75rem;
  }

  .ligne-heure { padding-top: 0; }
  .ligne-heure small { display: inline; margin-left: 0.25rem; }
  .ligne-statuts { margin-top: 0.25rem; }
  .ligne-geste { margin-top: 0.375rem; }
  .ligne-geste:empty { display: none; }
  .fiche-bouton { width: 100%; min-height: 2.75rem; }
}
</style>

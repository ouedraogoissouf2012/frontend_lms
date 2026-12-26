<template>
  <div class="champs">
    <div class="preference-item">
      <div class="preference-info">
        <label class="preference-label" for="rappels-ecole-actifs">Envoyer des rappels de séance par courriel</label>
        <p class="preference-description">Pour toutes les séances en direct de l’école. Chaque apprenant et chaque enseignant peut les couper pour lui-même.</p>
      </div>
      <label class="toggle-switch">
        <input id="rappels-ecole-actifs" v-model="saisie.rappels.actifs" type="checkbox" :disabled="verrouille">
        <span class="toggle-slider"></span>
      </label>
    </div>

    <fieldset class="champs-groupe" aria-label="Délais et destinataires des rappels" :disabled="verrouille || !saisie.rappels.actifs">
      <div class="champs-deux">
        <div class="champ">
          <label for="rappels-ecole-premier">Premier rappel</label>
          <select id="rappels-ecole-premier" v-model.number="saisie.rappels.premier_rappel_minutes" class="champ-liste">
            <option v-for="o in PREMIERS_RAPPELS" :key="o.minutes" :value="o.minutes">{{ o.libelle }}</option>
          </select>
        </div>
        <div class="champ">
          <label for="rappels-ecole-second">Second rappel</label>
          <select id="rappels-ecole-second" v-model.number="saisie.rappels.second_rappel_minutes" class="champ-liste">
            <option v-for="o in SECONDS_RAPPELS" :key="o.minutes" :value="o.minutes">{{ o.libelle }}</option>
          </select>
        </div>
      </div>
      <div class="champ">
        <span>Destinataires</span>
        <label class="champ-case"><input v-model="saisie.rappels.apprenants" type="checkbox">Apprenants de la classe</label>
        <label class="champ-case"><input v-model="saisie.rappels.enseignant" type="checkbox">Enseignant de la séance</label>
        <label class="champ-case"><input v-model="saisie.rappels.facultatives" type="checkbox">Aussi pour les séances facultatives</label>
      </div>
    </fieldset>

    <!-- Le fuseau vaut aussi pour la fiche de classe : il reste réglable quand les rappels sont coupés. -->
    <div class="champ">
      <label for="rappels-ecole-fuseau">Fuseau horaire de l’école</label>
      <select id="rappels-ecole-fuseau" v-model="saisie.zone" class="champ-liste" :disabled="verrouille">
        <option v-for="f in FUSEAUX" :key="f.zone" :value="f.zone">{{ f.libelle }}</option>
      </select>
      <span class="champ-aide">Toutes les heures de la fiche de classe et des courriels sont affichées dans ce fuseau.</span>
    </div>
  </div>
</template>

<script setup>
/**
 * Les champs de la carte « Rappels de séance » (lms_backend#1936, R4) : présentation pure de la saisie. Les listes
 * sont FERMÉES (celles du serveur) ; `verrouille` désactive tout (le coordinateur consulte, ou une écriture est en
 * cours). Les délais et les destinataires se désactivent aussi quand les rappels de l'école sont coupés ; le fuseau
 * reste réglable, car il vaut aussi pour la fiche de classe.
 */
import { FUSEAUX, PREMIERS_RAPPELS, SECONDS_RAPPELS } from '@/constants/rappelsDeLEcole'

const saisie = defineModel('saisie', { type: Object, required: true })
defineProps({ verrouille: { type: Boolean, default: true } })
</script>

<style scoped>
.champs,
.champs-groupe {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}

.champs-groupe {
  margin: 0;
  padding: 0;
  border: 0;
}

.champs-groupe:disabled {
  opacity: 0.55;
}

.champs-deux {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}

.champ {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  min-width: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.champ-liste {
  width: 100%;
  padding: 0.5rem 0.625rem;
  border-radius: 0.5rem;
  border: 1px solid var(--input-border);
  background: var(--input-bg);
  color: var(--text-primary);
  font-weight: 400;
}

/* Le fuseau, hors du groupe : désactivé (le coordinateur consulte), il doit se voir désactivé comme le groupe. */
.champs > .champ > .champ-liste:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.champ-case {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 400;
}

.champ-aide {
  font-weight: 400;
  color: var(--text-tertiary);
}

.preference-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 0.5rem;
}

.preference-label {
  display: block;
  margin-bottom: 0.25rem;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.preference-description {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.toggle-switch {
  position: relative;
  display: inline-block;
  flex: none;
  width: 50px;
  height: 26px;
}

.toggle-switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  inset: 0;
  cursor: pointer;
  border-radius: 26px;
  background-color: var(--border-neutral);
  transition: 0.3s;
}

.toggle-slider::before {
  position: absolute;
  content: "";
  left: 3px;
  bottom: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background-color: var(--white);
  transition: 0.3s;
}

input:checked + .toggle-slider {
  background-color: var(--blue-500);
}

input:checked + .toggle-slider::before {
  transform: translateX(24px);
}

.toggle-switch input:disabled + .toggle-slider {
  cursor: not-allowed;
  opacity: 0.5;
}

@media (max-width: 520px) {
  .champs-deux {
    grid-template-columns: 1fr;
  }

  .preference-item {
    align-items: flex-start;
  }
}
</style>

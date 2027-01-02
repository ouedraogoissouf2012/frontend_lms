<template>
  <!-- #867-a : le formulaire vit dans la fenêtre « Nouvelle classe » (NouvelleClasseFenetre), qui porte le titre. -->
  <form class="classe-creation" novalidate @submit.prevent="creer">
    <!-- Régions présentes dès le montage : une région ajoutée plus tard n'est pas annoncée. -->
    <p class="creation-erreur" role="alert">{{ erreur }}</p>
    <p class="creation-annonce" role="status" aria-live="polite">{{ annonce }}</p>

    <div v-for="c in CHAMPS_TEXTE" :key="c.nom" class="creation-champ">
      <label :for="id(c.nom)">{{ c.etiquette }}</label>
      <input
        :id="id(c.nom)"
        v-model="saisie[c.nom]"
        :data-champ="c.nom"
        type="text"
        :maxlength="c.max"
        autocomplete="off"
        :aria-required="c.exige ? 'true' : undefined"
        :aria-invalid="erreurs[c.nom] ? 'true' : 'false'"
        :aria-describedby="decrit(c)"
      >
      <p v-if="c.aide" :id="`${id(c.nom)}-aide`" class="creation-aide">{{ c.aide }}</p>
      <p :id="`${id(c.nom)}-erreur`" class="creation-champ-erreur">{{ erreurs[c.nom] }}</p>
    </div>

    <!-- #868-a (CL09, décision du 23/12) : la capacité est un CHOIX obligatoire ; un champ vide ne vaut plus « illimité ». -->
    <fieldset class="creation-champ creation-capacite" data-champ="capacite" :aria-describedby="`${id('effectif')}-erreur`">
      <legend>Capacité</legend>
      <label class="creation-choix">
        <input v-model="choixCapacite" type="radio" :name="id('capacite')" value="places">
        Nombre de places
      </label>
      <div class="creation-places">
        <label :for="id('effectif')">Places</label>
        <input
          :id="id('effectif')"
          v-model="saisie.effectif"
          data-champ="effectif"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          :disabled="choixCapacite !== 'places'"
          :aria-invalid="erreurs.effectif ? 'true' : 'false'"
          :aria-describedby="`${id('effectif')}-erreur`"
        >
      </div>
      <label class="creation-choix">
        <input v-model="choixCapacite" type="radio" :name="id('capacite')" value="sans_limite">
        Sans limite
      </label>
      <p :id="`${id('effectif')}-erreur`" class="creation-champ-erreur">{{ erreurs.effectif }}</p>
    </fieldset>

    <div class="creation-champ">
      <label :for="id('description')">Description (facultative)</label>
      <textarea
        :id="id('description')"
        v-model="saisie.description"
        data-champ="description"
        maxlength="2000"
        rows="2"
        :aria-invalid="erreurs.description ? 'true' : 'false'"
        :aria-describedby="`${id('description')}-erreur`"
      />
      <p :id="`${id('description')}-erreur`" class="creation-champ-erreur">{{ erreurs.description }}</p>
    </div>

    <!-- #868-a (CL10, décision du 23/12) : cochée par défaut ; décochée, la classe naît sans code (« Émettre un code » reste sur sa carte). -->
    <div class="creation-case">
      <input id="emettre-code" v-model="emettreCode" type="checkbox">
      <label for="emettre-code">Créer le code d’inscription maintenant</label>
    </div>

    <div class="creation-actions">
      <button type="button" class="creation-btn" @click="emit('annuler')">Annuler</button>
      <!-- aria-disabled, pas disabled : le bouton cliqué garde le focus clavier. -->
      <button type="submit" class="creation-btn creation-btn-principal" :aria-disabled="occupe ? 'true' : 'false'">Créer la classe</button>
    </div>
  </form>
</template>

<script setup>
/**
 * « Nouvelle classe » (#632) : crée une classe locale, `POST /classes`. La logique vit dans useClasseCreation.
 * Émet `creee` (la classe relue du serveur, avec son `code_inscription` quand il a été demandé) et `incertaine` (la
 * création a pu se faire sans réponse lisible) : dans les deux cas, l'écran relit sa liste. La période est omise : le
 * rattachement est un autre geste.
 *
 * #868-a (recette CL03, CL06, CL09, CL10) : « Nom de la classe » avec un exemple ; « Référence interne », qui ne donne
 * jamais accès à la classe ; la capacité, un choix obligatoire ; « Créer le code d'inscription maintenant », cochée.
 */
import { useId } from 'vue'
import { useClasseCreation } from '@/composables/useClasseCreation'

const emit = defineEmits(['creee', 'incertaine', 'annuler'])

// Les bornes sont celles de StoreClasseRequest.
const CHAMPS_TEXTE = Object.freeze([
  { nom: 'libelle', etiquette: 'Nom de la classe', aide: 'Par exemple : BTS 1 – Groupe A', max: 191, exige: true },
  {
    nom: 'code',
    etiquette: 'Référence interne (facultative)',
    aide: 'Elle ne donne pas accès à la classe : le code d’inscription est à part.',
    max: 50,
  },
])

// Un id utilisable en sélecteur CSS, quel que soit le préfixe de useId.
const base = `creation-${useId().replace(/[^\w-]/g, '-')}`
const id = (nom) => `${base}-${nom}`
const decrit = (c) => [c.aide ? `${id(c.nom)}-aide` : null, `${id(c.nom)}-erreur`].filter(Boolean).join(' ')

const { saisie, erreurs, erreur, annonce, occupe, choixCapacite, emettreCode, creer } = useClasseCreation({
  onCreee: (classe) => emit('creee', classe),
  onIncertaine: () => emit('incertaine'),
})

// #867-a : la fenêtre lit l'envoi en vol, pour ne pas se fermer avant sa réponse.
defineExpose({ occupe })
</script>

<style scoped>
.classe-creation {
  display: grid;
  gap: var(--spacing-sm);
}

.creation-erreur,
.creation-annonce,
.creation-champ-erreur,
.creation-aide {
  margin: 0;
}

.creation-erreur,
.creation-champ-erreur {
  color: var(--color-danger, var(--text-primary));
}

.creation-aide {
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.creation-champ {
  display: grid;
  gap: var(--spacing-sm);
}

.creation-champ label {
  font-weight: 600;
  color: var(--text-primary);
}

.creation-champ input,
.creation-champ textarea {
  padding: var(--spacing-sm);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.creation-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--spacing-sm);
}

.creation-btn {
  padding: var(--spacing-sm) var(--spacing-md);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-primary);
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-weight: 600;
  cursor: pointer;
}

.creation-btn-principal {
  background: var(--btn-primary-bg);
  border-color: transparent;
  color: var(--btn-primary-text);
}

.creation-capacite {
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  padding: var(--spacing-sm) var(--spacing-md);
}

.creation-capacite legend {
  font-weight: 600;
  color: var(--text-primary);
}

.creation-choix,
.creation-case {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  color: var(--text-primary);
}

.creation-places {
  display: grid;
  gap: var(--spacing-xs, var(--spacing-sm));
  padding-left: var(--spacing-lg);
}

.creation-places input:disabled {
  opacity: 0.6;
}

.creation-btn[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>

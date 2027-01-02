<template>
  <section class="classe-programme" data-test="classe-programme">
    <ContentLoader v-if="chargement" text="Chargement du programme..." />

    <div v-else-if="erreur" class="programme-erreur" role="alert">
      <p>{{ erreur }}</p>
      <button v-if="peutReessayer" type="button" class="programme-reessayer" @click="charger">Réessayer</button>
    </div>

    <template v-else-if="fiche">
      <FicheEnTete integree :fiche="fiche" :heure-affichee="heureAffichee" :rang-de-la-semaine="rangDeLaSemaine" :a-la-une="aLaUne" />
      <FicheProgramme
        v-model:filtre="filtre"
        v-model:portee="portee"
        :lecteur="fiche.lecteur"
        :semaines="semaines"
        :fuseau="fiche.fuseau"
        :heure-affichee="heureAffichee"
        :aujourdhui="aujourdhui"
      />
    </template>
  </section>
</template>

<script setup>
/**
 * #913 (F5a) : l'onglet « Programme » de la fiche de classe du personnel (`ClasseDetails`) : la fiche de la classe
 * (`GET /lms/classes/{id}/programme`, lms_backend#1975 et #1983) lue par l'enseignant de la classe ou par la gestion,
 * avec ses chiffres. Mêmes composants que la fiche de l'apprenant (`components/classes/fiche/*`) : le serveur dit à
 * quel titre le compte lit (`lecteur`), l'écran en suit.
 *
 * Chargée à la PREMIÈRE ouverture de l'onglet (`actif`), puis gardée, comme l'onglet Résultats (#683). `classeId` est
 * l'identifiant de l'espace source de l'école, celui que la fiche accepte.
 */
import { toRef, watch } from 'vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import FicheEnTete from '@/components/classes/fiche/FicheEnTete.vue'
import FicheProgramme from '@/components/classes/fiche/FicheProgramme.vue'
import { useFicheDeClasse } from '@/composables/useFicheDeClasse'

const props = defineProps({
  classeId: { type: Number, required: true },
  actif: { type: Boolean, default: true },
})

const {
  fiche, chargement, erreur, peutReessayer, filtre, portee, aujourdhui, heureAffichee, semaines, aLaUne, rangDeLaSemaine, charger,
} = useFicheDeClasse(toRef(props, 'classeId'))

let ouvert = false
watch(() => props.actif, (actif) => {
  if (!actif || ouvert) return
  ouvert = true
  charger()
}, { immediate: true })
</script>

<style scoped>
.classe-programme {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  min-width: 0;
}

.programme-erreur {
  padding: 1.25rem;
  border: 1px solid var(--error-border);
  border-radius: 0.75rem;
  background: var(--error-bg);
  color: var(--error-text);
  text-align: center;
}

.programme-erreur p { margin: 0; }

.programme-reessayer {
  margin-top: 0.75rem;
  padding: 0.5rem 1rem;
  border: 1px solid var(--border-primary);
  border-radius: 0.5rem;
  background: var(--btn-secondary-bg);
  color: var(--btn-secondary-text);
  font-weight: 600;
  cursor: pointer;
}

.programme-reessayer:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
</style>

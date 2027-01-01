<template>
  <DashboardLayout>
    <div class="fiche-classe">
      <router-link :to="{ name: 'student-courses' }" class="fiche-retour">
        <i class="fa fa-arrow-left" aria-hidden="true"></i> Mes Cours
      </router-link>

      <ContentLoader v-if="chargement" text="Chargement de la fiche de la classe..." />

      <div v-else-if="erreur" class="fiche-erreur" role="alert">
        <p>{{ erreur }}</p>
        <button v-if="peutReessayer" type="button" class="fiche-reessayer" @click="charger">Réessayer</button>
      </div>

      <template v-else-if="fiche">
        <FicheEnTete :fiche="fiche" :heure-affichee="heureAffichee" :rang-de-la-semaine="rangDeLaSemaine" :a-la-une="aLaUne" />
        <FicheManques :manques="manques" :fuseau="fiche.fuseau" />
        <FicheProgramme
          v-model:filtre="filtre"
          :semaines="semaines"
          :fuseau="fiche.fuseau"
          :heure-affichee="heureAffichee"
          :aujourdhui="aujourdhui"
        />
      </template>
    </div>
  </DashboardLayout>
</template>

<script setup>
/**
 * #913 (F3) : la fiche de classe, vue de l'apprenant (`/student/classes/:id`, id de l'espace source de l'école).
 * Orchestrateur : la donnée vit dans `useFicheDeClasse`, l'écran dans `components/classes/fiche/*`. Le serveur
 * décide qui lit (apprenant inscrit et actif, sinon 403 `not_in_class`) ; l'écran dit son refus, sans rien deviner.
 */
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import FicheEnTete from '@/components/classes/fiche/FicheEnTete.vue'
import FicheManques from '@/components/classes/fiche/FicheManques.vue'
import FicheProgramme from '@/components/classes/fiche/FicheProgramme.vue'
import { useFicheDeClasse } from '@/composables/useFicheDeClasse'

defineOptions({ name: 'StudentClasseFiche' })

const route = useRoute()
const id = computed(() => route.params.id)

const {
  fiche, chargement, erreur, peutReessayer, filtre, aujourdhui, heureAffichee, semaines, manques, aLaUne, rangDeLaSemaine, charger,
} = useFicheDeClasse(id)

watch(id, () => { charger() }, { immediate: true })
</script>

<style scoped>
.fiche-classe {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  max-width: 1280px;
  margin: 0 auto;
}

.fiche-retour {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--primary-color);
  font-size: 0.875rem;
  font-weight: 600;
  text-decoration: none;
}

.fiche-retour:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }

.fiche-erreur {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 1rem 1.25rem;
  border: 1px solid var(--error-border);
  border-radius: 0.75rem;
  background: var(--error-bg);
  color: var(--error-text);
}

.fiche-erreur p { margin: 0; }

.fiche-reessayer {
  min-height: 2.5rem;
  padding: 0.5rem 1rem;
  border: 0;
  border-radius: 0.5rem;
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  font-weight: 600;
  cursor: pointer;
}
</style>

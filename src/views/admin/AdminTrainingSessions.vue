<template>
  <DashboardLayout>
    <div class="admin-institutions-container">
      <div class="header-section">
        <div class="header-content">
          <h1 class="page-title">Sessions de formation</h1>
          <!-- #606 : à quoi sert l'écran, en une phrase prouvée par le back (les dates, le brouillon, les transitions). -->
          <p class="page-subtitle">Créez une formation (son programme), puis ses périodes : chacune porte ses dates (inscriptions, début et fin des cours, attestation) et avance de brouillon à publiée, puis close et archivée.</p>
        </div>
        <button type="button" class="refresh-btn" :disabled="loading" @click="load()">
          Actualiser
        </button>
      </div>

      <p v-if="error" class="banner" role="alert">{{ error }}</p>
      <!-- Présente DÈS LE MONTAGE (revue #441, A4) : une région d'annonce créée avec
           son contenu n'est pas toujours lue. Vide, elle ne prend aucune place. -->
      <p class="status-region" :class="{ banner: notice }" role="status" aria-live="polite">{{ notice }}</p>

      <!-- #783 : la formation se crée, et sa réussite se dit, DANS sa section ; la liste des formations est dessous. -->
      <FormationCreation
        :programmes="programmes"
        :programmes-erreur="programmesErreur"
        :programmes-tronques="programmesTronques"
        :nouveau-id="programmeNouveauId"
        @creee="formationCreee"
      />

      <!-- #784 : la période se crée, et sa réussite se dit, DANS sa section ; elle est ensuite en tête de la liste. -->
      <PeriodeCreation
        :programmes="programmes"
        :programmes-erreur="programmesErreur"
        :programmes-tronques="programmesTronques"
        :formation-choisie="programmeNouveauId"
        @creee="periodeCreee"
        @voir="voirPeriode"
      />

      <!-- #611 : les archivées sont masquées par défaut (lms_backend#1290) ; cette case les montre. -->
      <p class="archivees-filtre">
        <input id="voir-archivees" type="checkbox" :checked="voirArchivees" @change="basculerArchivees($event.target.checked)">
        <label for="voir-archivees">Voir les périodes archivées</label>
      </p>

      <ContentLoader v-if="loading" text="Chargement des sessions..." />
      <p v-else-if="periodes.length === 0">{{ voirArchivees ? 'Aucune période pour le moment.' : ERROR_MESSAGES.periodesArchiveesMasquees }}</p>

      <TrainingPeriodCard
        v-for="p in periodes"
        :key="p.id"
        :periode="p"
        :busy="estOccupee(p.id)"
        :nouvelle="p.id === periodeNouvelleId"
        :data-periode-id="p.id"
        @transition="(action) => onTransition(p, action)"
        @modifiee="majPeriode"
        @supprimer="supprimer(p)"
        @en-cours="designerEnCours(p)"
      />

      <p v-if="lastPage > 1">
        <button type="button" class="refresh-btn" :disabled="page <= 1" @click="load(page - 1)">Précédent</button>
        Page {{ page }} / {{ lastPage }}
        <button type="button" class="refresh-btn" :disabled="page >= lastPage" @click="load(page + 1)">Suivant</button>
      </p>
    </div>
  </DashboardLayout>
</template>

<script setup>
import { nextTick, onMounted } from 'vue'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import TrainingPeriodCard from '@/components/admin/TrainingPeriodCard.vue'
import FormationCreation from '@/components/admin/sessions/FormationCreation.vue'
import PeriodeCreation from '@/components/admin/sessions/PeriodeCreation.vue'
import { useAdminTrainingSessions } from '@/composables/useAdminTrainingSessions'
import { ERROR_MESSAGES } from '@/constants/errorMessages'


const {
  periodes, loading, error, notice, page, lastPage,
  programmeNouveauId, periodeNouvelleId, estOccupee, voirArchivees, programmes, programmesErreur, programmesTronques,
  load, formationCreee, periodeCreee, transitionner, basculerArchivees, chargerProgrammes,
  majPeriode, supprimer, designerEnCours,
} = useAdminTrainingSessions()

/**
 * Après une transition, le bouton cliqué a disparu (il n'est plus permis) : le focus
 * partirait sur <body>. On le remet sur la même carte, à son premier bouton actif,
 * ou sur la carte elle-même s'il n'en reste aucun (revue #441, A3). Une carte archivée qui a quitté la liste
 * (#611) rend le focus à la case « Voir les périodes archivées ».
 */
async function onTransition(periode, action) {
  await transitionner(periode, action)
  await nextTick()
  const carte = document.querySelector(`[data-periode-id="${periode.id}"]`)
  const cible = carte ? (carte.querySelector('button.transition-btn:not([disabled])') ?? carte) : document.getElementById('voir-archivees')
  cible?.focus()
}


onMounted(() => {
  load()
  chargerProgrammes()
})

/** #784 : « Voir la période » porte le focus sur sa carte, en tête de liste. */
async function voirPeriode(id) {
  await nextTick()
  const carte = document.querySelector(`[data-periode-id="${id}"]`)
  carte?.scrollIntoView?.({ block: 'center' })
  carte?.focus()
}
</script>

<style scoped lang="scss">
@use '../../assets/styles/admin-shared';

/* #778 : aucune largeur maximale — un formulaire occupe toute la largeur de la page. */
.admin-institutions-container {
  padding: var(--spacing-xl);
}

.banner,
.card {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-md);
}

.status-region:empty {
  display: block;
  margin: 0;
  padding: 0;
  border: 0;
}

.archivees-filtre {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  margin: 0 0 var(--spacing-md);
}
</style>

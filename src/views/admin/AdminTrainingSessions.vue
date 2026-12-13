<template>
  <DashboardLayout>
    <div class="admin-institutions-container">
      <div class="header-section">
        <div class="header-content">
          <h1 class="page-title">Sessions de formation</h1>
          <!-- #606 : à quoi sert l'écran, en une phrase prouvée par le back (les dates, le brouillon, les transitions). -->
          <p class="page-subtitle">Créez une formation (son programme), puis ses sessions : chacune porte ses dates (inscriptions, début, fin, attestation) et avance de brouillon à publiée, puis close et archivée.</p>
        </div>
        <button type="button" class="refresh-btn" :disabled="loading" @click="load()">
          Actualiser
        </button>
      </div>

      <p v-if="error" class="banner" role="alert">{{ error }}</p>
      <!-- Présente DÈS LE MONTAGE (revue #441, A4) : une région d'annonce créée avec
           son contenu n'est pas toujours lue. Vide, elle ne prend aucune place. -->
      <p class="status-region" :class="{ banner: notice }" role="status" aria-live="polite">{{ notice }}</p>

      <form class="card" @submit.prevent="onProgramme">
        <h2>1. La formation (son programme)</h2>
        <label for="titre">Titre</label>
        <input id="titre" v-model="titre" required maxlength="191" class="field">
        <label for="description">Description</label>
        <textarea id="description" v-model="description" maxlength="5000" rows="3" class="field" />
        <button type="submit" class="refresh-btn" :disabled="saving">Créer le programme</button>
      </form>

      <form class="card" @submit.prevent="onPeriode">
        <h2>2. Une session de cette formation</h2>
        <!-- #606 : la formation se CHOISIT (GET /programs, lms_backend#1206). Sans liste lisible, pas de création. -->
        <label for="program_id">Formation (programme)</label>
        <select id="program_id" v-model="periode.program_id" required class="field" :disabled="!!programmesErreur">
          <option value="">Choisissez une formation</option>
          <option v-for="p in programmes" :key="p.id" :value="String(p.id)">{{ libelleProgramme(p) }}</option>
        </select>
        <p v-if="programmesErreur" class="programmes-erreur" role="alert">{{ programmesErreur }}</p>
        <p v-if="programmesTronques" class="programmes-borne">Seules les {{ PROGRAMMES_PAGES_MAX * 100 }} premières formations sont proposées.</p>
        <label for="libelle">Libellé</label>
        <input id="libelle" v-model="periode.libelle" required maxlength="191" class="field">
        <label for="enrollment_opens_at">Ouverture des inscriptions</label>
        <input id="enrollment_opens_at" v-model="periode.enrollment_opens_at" type="date" class="field">
        <label for="enrollment_closes_at">Fermeture des inscriptions</label>
        <input id="enrollment_closes_at" v-model="periode.enrollment_closes_at" type="date" class="field">
        <label for="starts_on">Début</label>
        <input id="starts_on" v-model="periode.starts_on" type="date" class="field">
        <label for="ends_on">Fin</label>
        <input id="ends_on" v-model="periode.ends_on" type="date" class="field">
        <label for="certificate_available_at">Certificat disponible</label>
        <input id="certificate_available_at" v-model="periode.certificate_available_at" type="date" class="field">
        <label for="tarif">Tarif (unité la plus petite, optionnel)</label>
        <input id="tarif" v-model="periode.tarif" type="number" min="0" step="1" class="field">
        <label for="devise">Devise (3 lettres)</label>
        <input id="devise" v-model="periode.devise" maxlength="3" class="field">
        <button type="submit" class="refresh-btn" :disabled="saving || !!programmesErreur">Créer la période</button>
      </form>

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
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import TrainingPeriodCard from '@/components/admin/TrainingPeriodCard.vue'
import { PROGRAMMES_PAGES_MAX, libelleProgramme, useAdminTrainingSessions } from '@/composables/useAdminTrainingSessions'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

const titre = ref('')
const description = ref('')
const periode = reactive({
  program_id: '',
  libelle: '',
  enrollment_opens_at: '',
  enrollment_closes_at: '',
  starts_on: '',
  ends_on: '',
  certificate_available_at: '',
  tarif: '',
  devise: '',
})

const {
  periodes, loading, error, notice, page, lastPage,
  dernierProgrammeId, saving, estOccupee, voirArchivees, programmes, programmesErreur, programmesTronques,
  load, creerProgramme, creerPeriode, transitionner, basculerArchivees, chargerProgrammes,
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

// #606 : le programme qu'on vient de créer est choisi.
watch(dernierProgrammeId, (id) => {
  if (id) periode.program_id = String(id)
})

onMounted(() => {
  load()
  chargerProgrammes()
})

async function onProgramme() {
  const ok = await creerProgramme(titre.value, description.value)
  if (ok) {
    titre.value = ''
    description.value = ''
  }
}

async function onPeriode() {
  const payload = {
    program_id: Number(periode.program_id),
    libelle: periode.libelle,
    enrollment_opens_at: periode.enrollment_opens_at,
    enrollment_closes_at: periode.enrollment_closes_at,
    starts_on: periode.starts_on,
    ends_on: periode.ends_on,
    certificate_available_at: periode.certificate_available_at,
  }
  if (periode.tarif !== '') payload.tarif = Number(periode.tarif)
  if (periode.devise) payload.devise = periode.devise
  const ok = await creerPeriode(payload)
  if (ok) {
    periode.libelle = ''
    periode.enrollment_opens_at = ''
    periode.enrollment_closes_at = ''
    periode.starts_on = ''
    periode.ends_on = ''
    periode.certificate_available_at = ''
    periode.tarif = ''
    periode.devise = ''
  }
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

.field {
  display: block;
  width: 100%;
  margin: var(--spacing-sm) 0 var(--spacing-md);
  padding: var(--spacing-sm);
  color: var(--text-primary);
  background: var(--bg-secondary);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
}
</style>

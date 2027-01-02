<template>
  <DashboardLayout>
    <div class="admin-institutions-container">
      <div class="header-section">
        <div class="header-content">
          <h1 class="page-title">Sessions de formation</h1>
          <!-- #606 : à quoi sert l'écran, en une phrase prouvée par le back (les dates, le brouillon, les transitions). -->
          <p class="page-subtitle">Créez une formation (son programme), puis ses périodes : chacune porte ses dates (inscriptions, début et fin des cours, attestation) et avance de brouillon à publiée, puis close et archivée.</p>
        </div>
        <!-- #867-b (UX01, décision du 23/12) : les créations s'ouvrent en fenêtre sur la liste. « Nouvelle session »
             d'abord : une session se crée pour une formation existante (#866) ; « Nouvelle formation » est secondaire. -->
        <div class="header-actions">
          <button ref="boutonNouvelleSession" type="button" class="btn-nouvelle" @click="ouvrirSession">Nouvelle session</button>
          <button ref="boutonNouvelleFormation" type="button" class="refresh-btn" @click="ouvrirFormation">Nouvelle formation</button>
          <button type="button" class="refresh-btn" :disabled="loading" @click="load()">
            Actualiser
          </button>
        </div>
      </div>

      <!-- #867-b (CL05) : l'erreur de chargement n'est pas un état vide ; « Réessayer » sur une panne passagère seulement. -->
      <div v-if="error" class="banner erreur-de-chargement" role="alert">
        <span>{{ error }}</span>
        <button v-if="peutReessayer" type="button" class="refresh-btn" @click="load()">Réessayer</button>
      </div>
      <!-- Présente DÈS LE MONTAGE (revue #441, A4) : une région d'annonce créée avec
           son contenu n'est pas toujours lue. Vide, elle ne prend aucune place. -->
      <p class="status-region" :class="{ banner: notice }" role="status" aria-live="polite">{{ notice }}</p>
      <!-- #867-b : une création en fenêtre se dit ICI, avec l'étape suivante et le moyen d'y aller. -->
      <CreationAnnoncee :creation="derniereCreation" @voir="voirPeriode" @creer-session="ouvrirSession" />

      <NouvelleFormationFenetre v-model="formationOuverte" @creee="formationCreeeEnFenetre" />
      <NouvelleSessionFenetre
        v-model="sessionOuverte"
        :programmes="programmes"
        :programmes-erreur="programmesErreur"
        :programmes-tronques="programmesTronques"
        :formation-choisie="formationRetenue"
        @creee="sessionCreeeEnFenetre"
      />

      <!-- #783 : les formations de l'école ; celle qui vient d'être créée est marquée « Nouvelle ». -->
      <FormationsDeLEcole
        :programmes="programmes"
        :erreur="programmesErreur"
        :tronques="programmesTronques"
        :nouveau-id="programmeNouveauId"
      />

      <!-- #611 : les archivées sont masquées par défaut (lms_backend#1290) ; cette case les montre. -->
      <p class="archivees-filtre">
        <input id="voir-archivees" type="checkbox" :checked="voirArchivees" @change="basculerArchivees($event.target.checked)">
        <label for="voir-archivees">Voir les périodes archivées</label>
      </p>

      <ContentLoader v-if="loading" text="Chargement des sessions..." />
      <SessionsEtatVide v-else-if="etatVide" :etat="etatVide" @creer="ouvrirSession" />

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
import { nextTick, onMounted, ref } from 'vue'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import TrainingPeriodCard from '@/components/admin/TrainingPeriodCard.vue'
import CreationAnnoncee from '@/components/admin/sessions/CreationAnnoncee.vue'
import FormationsDeLEcole from '@/components/admin/sessions/FormationsDeLEcole.vue'
import NouvelleFormationFenetre from '@/components/admin/sessions/NouvelleFormationFenetre.vue'
import NouvelleSessionFenetre from '@/components/admin/sessions/NouvelleSessionFenetre.vue'
import SessionsEtatVide from '@/components/admin/sessions/SessionsEtatVide.vue'
import { useAdminTrainingSessions } from '@/composables/useAdminTrainingSessions'
import { useEtatVideDesSessions } from '@/composables/useEtatVideDesSessions'
import { useFenetreDeCreation } from '@/composables/useFenetreDeCreation'


const {
  periodes, loading, error, peutReessayer, notice, page, lastPage,
  programmeNouveauId, periodeNouvelleId, estOccupee, voirArchivees, programmes, programmesErreur, programmesTronques,
  load, formationCreee, periodeCreee, transitionner, basculerArchivees, chargerProgrammes,
  majPeriode, supprimer, designerEnCours,
} = useAdminTrainingSessions()

const { etat: etatVide } = useEtatVideDesSessions({ periodes, loading, error, voirArchivees })

/**
 * #867-b : les deux fenêtres de création et la dernière création, que la page annonce. Un succès ferme la fenêtre, puis
 * relit : les formations, ou la liste des sessions (la nouvelle en tête, marquée « Nouvelle »). La fenêtre « Nouvelle
 * session » rouvre un formulaire vide, sa formation présélectionnée : la dernière créée, ou celle de la dernière
 * session créée (#784 : la formation reste choisie d'une création à la suivante).
 */
const derniereCreation = ref(null)
const formationRetenue = ref(null)
const retenir = (id) => { if (Number.isInteger(id)) formationRetenue.value = id }
// `boutonNouvelle…` : les références de gabarit des boutons de l'en-tête, où le focus revient si l'ouvreur a disparu.
const {
  ouverte: formationOuverte, boutonNouveau: boutonNouvelleFormation, ouvrir: ouvrirFormation, surCreation: formationCreeeEnFenetre,
} = useFenetreDeCreation(async (programme) => {
  derniereCreation.value = { genre: 'formation', objet: programme }
  retenir(programme?.id)
  await formationCreee(programme)
})
const {
  ouverte: sessionOuverte, boutonNouveau: boutonNouvelleSession, ouvrir: ouvrirSession, surCreation: sessionCreeeEnFenetre,
} = useFenetreDeCreation(async (periode) => {
  derniereCreation.value = { genre: 'session', objet: periode }
  retenir(periode?.program_id)
  await periodeCreee(periode)
})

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

/** #784, #867-b : « Voir la session » porte le focus sur sa carte, en tête de liste. */
async function voirPeriode(id) {
  await nextTick()
  const carte = document.querySelector(`[data-periode-id="${id}"]`)
  carte?.scrollIntoView?.({ block: 'center' })
  carte?.focus()
}
</script>

<style scoped lang="scss">
@use '../../assets/styles/admin-shared';

/* #778 : aucune largeur maximale. #867-b : les formulaires de création s'ouvrent en fenêtre (décision du 23/12). */
.admin-institutions-container {
  padding: var(--spacing-xl);
}

.header-section {
  flex-wrap: wrap;
}

.header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}

.btn-nouvelle {
  padding: var(--spacing-md) var(--spacing-lg);
  border: none;
  border-radius: var(--radius-md);
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  font-weight: 600;
  cursor: pointer;
}

.btn-nouvelle:hover {
  background: var(--btn-primary-hover);
}

.erreur-de-chargement {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-sm) var(--spacing-md);
  color: var(--error-text);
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

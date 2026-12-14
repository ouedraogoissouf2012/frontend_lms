<template>
  <DashboardLayout>
    <FormPage ref="gabarit" titre="Demandes d'ouverture" sous-titre="Valider ou refuser une école autonome">
      <div class="demandes-barre">
        <p class="demandes-synthese">{{ synthese }}</p>
        <button type="button" class="refresh-btn" :aria-disabled="peutRecharger ? 'false' : 'true'" @click="peutRecharger && load()">
          Actualiser
        </button>
      </div>

      <!-- #780 (R3) : un refus réussi se dit ICI, sous le titre où va le focus. Région présente DÈS le montage. -->
      <p class="demandes-succes" :class="{ 'demandes-succes--visible': messageRefus }" role="status">{{ messageRefus }}</p>

      <!-- Région présente DÈS le montage et jamais masquée : seule la présentation suit l'erreur. -->
      <p class="annonce" :class="{ 'error-banner': error }" role="alert">{{ error }}</p>

      <LienActivationEncadre
        ref="encadre"
        :lien-activation="lienActivation"
        :validation="validation"
        :suivi-epuise="suiviEpuise"
        :alerte-du-suivi="alerteDuSuivi"
        :validation-en-vol="motifRetenue === 'validation'"
        @transmis="onTransmis"
        @actualiser="actualiserLEnvoi"
      />

      <ContentLoader v-if="loading" text="Chargement des demandes..." />

      <p v-else-if="demandes.length === 0 && !validation" class="demandes-vide">Aucune demande en attente.</p>

      <div v-else class="demandes-liste">
        <DemandeOuvertureCarte
          v-for="d in demandes"
          :key="d.id"
          v-model:identifiant="slugs[d.id]"
          :demande="d"
          :peut-valider="peutValider(d.id)"
          :peut-refuser="peutRefuser(d.id)"
          :id-raison-validation="idRaisonValidation"
          :erreurs="erreursValidation.id === d.id ? erreursValidation : SANS_ERREUR_VALIDATION"
          @valider="onValider(d)"
          @refuser="ouvrirRefus(d)"
        />
      </div>

      <nav v-if="lastPage > 1" class="demandes-pages" aria-label="Pages des demandes">
        <button type="button" class="refresh-btn" :aria-disabled="peutRecharger && page > 1 ? 'false' : 'true'" @click="peutRecharger && page > 1 && load(page - 1)">Précédent</button>
        <span>Page {{ page }} / {{ lastPage }}</span>
        <button type="button" class="refresh-btn" :aria-disabled="peutRecharger && page < lastPage ? 'false' : 'true'" @click="peutRecharger && page < lastPage && load(page + 1)">Suivant</button>
      </nav>

      <!-- #781 (D3) : où l'on en est APRÈS la décision. -->
      <DemandesTraitees
        :statut="traitees.statut.value"
        :lignes="traitees.lignes.value"
        :loading="traitees.loading.value"
        :error="traitees.error.value"
        :page="traitees.page.value"
        :last-page="traitees.lastPage.value"
        @choisir="traitees.choisir"
        @page="traitees.charger"
      />
    </FormPage>

    <RefusDemandeModale
      v-model:show="refus.ouvert"
      :demande="refus.demande"
      :erreurs="erreursRefus"
      :occupee="refus.demande ? estOccupee(refus.demande.id) : false"
      @confirmer="onConfirmerRefus"
    />
  </DashboardLayout>
</template>

<script setup>
/**
 * « Demandes d'ouverture » (supradmin). #779 : la page refaite (remarque n° 2 du test du 12/12, « un ramassis côté
 * UX/UI ») — une carte lisible par demande (DemandeOuvertureCarte), le refus dans une fenêtre de confirmation
 * (RefusDemandeModale), le lien d'activation dans un encadré (LienActivationEncadre). Les règles restent celles du
 * composable : une seule validation à la fois, un lien affiché bloque les autres validations (#418).
 */
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import ContentLoader from '@/components/common/ContentLoader.vue'
import FormPage from '@/components/ui/FormPage.vue'
import DemandeOuvertureCarte from '@/components/admin/demandes/DemandeOuvertureCarte.vue'
import LienActivationEncadre from '@/components/admin/demandes/LienActivationEncadre.vue'
import RefusDemandeModale from '@/components/admin/demandes/RefusDemandeModale.vue'
import DemandesTraitees from '@/components/admin/demandes/DemandesTraitees.vue'
import { useAdminSchoolRequests } from '@/composables/useAdminSchoolRequests'
import { useDemandesTraitees } from '@/composables/useDemandesTraitees'
import { useGardeLienAffiche } from '@/composables/useGardeLienAffiche'
import { formatDateLong } from '@/utils/formatters'

const slugs = reactive({})
const gabarit = ref(null)
const encadre = ref(null)

const {
  demandes, loading, error, page, lastPage, total, estOccupee, peutValider, peutRefuser, motifRetenue,
  lienActivation, validation, erreursValidation, suiviEpuise, alerteDuSuivi, erreursRefus, messageRefus,
  load, valider, refuser, effacerErreurRefus, fermerLien, actualiserLEnvoi,
} = useAdminSchoolRequests()
// #781 (D3) : les demandes tranchées, relues après chaque décision.
const traitees = useDemandesTraitees()
/** Une carte dont la validation n'a pas échoué n'a rien à dire. */
const SANS_ERREUR_VALIDATION = Object.freeze({ slug: '', general: '' })

// C1 : quitter l'écran ou recharger ne détruit plus le lien en silence.
useGardeLienAffiche(motifRetenue)

/** Une seule source pour la raison lue avec un « Valider » refusé : le motif du composable. */
const idRaisonValidation = computed(() => ({ lien: 'raison-validation', validation: 'raison-en-vol' })[motifRetenue.value])
// Remarque 6 : pas de relecture de la liste pendant une validation en vol.
const peutRecharger = computed(() => !loading.value && motifRetenue.value !== 'validation')

/**
 * La vue d'ensemble : combien de demandes attendent, et depuis quand. Le serveur sert les demandes en attente de la
 * plus ancienne à la plus récente (`orderBy('created_at')`, lms#1882) : la première de la PREMIÈRE page est donc la
 * plus ancienne. Sur une autre page, on ne le sait pas : la date n'est pas dite.
 */
const synthese = computed(() => {
  if (loading.value || !total.value) return ''
  const nombre = total.value === 1 ? '1 demande en attente' : `${total.value} demandes en attente`
  const plusAncienne = page.value === 1 ? formatDateLong(demandes.value[0]?.created_at, { fallback: '' }) : ''

  return plusAncienne ? `${nombre} · la plus ancienne reçue le ${plusAncienne}` : nombre
})

watch(demandes, (list) => {
  for (const d of list) {
    if (slugs[d.id] === undefined) slugs[d.id] = d.slug_souhaite || ''
  }
}, { immediate: true })

onMounted(() => {
  load()
  traitees.charger()
})

/*
 * Focus (D17) : le bouton cliqué disparaît à chaque issue (la carte quitte la liste, la
 * boîte du lien se ferme). Le focus va là où l'action continue, jamais sur <body>.
 */
const focaliserTitre = () => gabarit.value?.focaliserTitre()

async function onValider(d) {
  if (!peutValider(d.id)) return
  if (await valider(d.id, slugs[d.id])) {
    await nextTick()
    encadre.value?.focaliserTitre()
    traitees.charger(1)
  }
}

async function onTransmis() {
  fermerLien()
  await nextTick()
  focaliserTitre()
}

/*
 * Le refus : la carte ouvre la fenêtre ; la fenêtre confirme. Fermée sans refus (Annuler, Échap), le focus revient au
 * bouton qui l'a ouverte. Refusée, la carte disparaît : le focus va au titre.
 */
const refus = reactive({ ouvert: false, demande: null })
let declencheur = null

function ouvrirRefus(d) {
  if (!peutRefuser(d.id)) return
  effacerErreurRefus()
  declencheur = document.activeElement
  refus.demande = d
  refus.ouvert = true
}

watch(() => refus.ouvert, (ouvert) => {
  if (ouvert) return
  if (declencheur?.isConnected) declencheur.focus()
  declencheur = null
})

async function onConfirmerRefus(motif) {
  const d = refus.demande
  if (!d || !peutRefuser(d.id)) return
  if (await refuser(d.id, motif)) {
    declencheur = null
    refus.ouvert = false
    refus.demande = null
    await nextTick()
    focaliserTitre()
    traitees.charger(1)
  }
}
</script>

<style scoped lang="scss">
@use '../../assets/styles/admin-shared';

.demandes-barre {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm) var(--spacing-md);
  align-items: center;
  justify-content: space-between;
}

.demandes-synthese,
.demandes-vide,
.demandes-succes,
.annonce {
  margin: 0;
}

.demandes-succes--visible {
  padding: var(--spacing-md) var(--spacing-lg);
  font-weight: 500;
  color: var(--success-text);
  background: var(--success-bg);
  border: 1px solid var(--success-border);
  border-radius: var(--radius-lg);
}

.demandes-synthese,
.demandes-vide {
  color: var(--text-secondary);
}

.error-banner {
  padding: var(--spacing-md) var(--spacing-lg);
  color: var(--error-text);
  background: var(--error-bg);
  border: 1px solid var(--error-border);
  border-radius: var(--radius-lg);
}

.demandes-liste {
  display: grid;
  gap: var(--spacing-md);
}

.demandes-pages {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  align-items: center;
  justify-content: center;
}

.refresh-btn[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>

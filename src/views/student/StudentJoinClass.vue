<template>
  <DashboardLayout>
    <!-- #856 : la maquette validée par le user (15/12) — une carte de 480px au plus, centrée. Cette borne est une
         décision du user, exceptée EXACTEMENT par la garde #778 (EXCEPTIONS_DECISION_USER_856). -->
    <div class="rejoindre">
      <section data-rejoindre-carte class="rejoindre__carte w-full max-w-[480px]" aria-labelledby="rejoindre-titre">
        <RejoindreSaisie
          v-if="!result"
          ref="saisie"
          v-model:code="code"
          :submitting="submitting"
          :error="error"
          :saisie-invalide="saisieInvalide"
          @envoyer="rejoindre"
        />
        <!-- Région présente DÈS le montage (une région ajoutée avec son contenu n'est pas annoncée). -->
        <div class="join-region" role="status" aria-live="polite">
          <RejoindreIssue v-if="result" ref="carteIssue" :issue="result.issue" :libelle="result.libelle" @recommencer="recommencer" />
        </div>
      </section>
    </div>
  </DashboardLayout>
</template>

<script setup>
/**
 * Rejoindre une classe par son code (#391), selon la maquette validée (#856). Route gardée par
 * `peutInscrireLocalement` (sans liste d'apprenants propre à l'établissement, aucun code n'existe). La logique vit
 * dans useJoinClass ; le serveur reste juge du code et des limites d'essais.
 */
import { ref, watch } from 'vue'
import DashboardLayout from '@/components/layout/DashboardLayout.vue'
import RejoindreIssue from '@/components/rejoindreClasse/RejoindreIssue.vue'
import RejoindreSaisie from '@/components/rejoindreClasse/RejoindreSaisie.vue'
import { useJoinClass } from '@/composables/useJoinClass'

defineOptions({ name: 'StudentJoinClass' })

const { code, submitting, error, saisieInvalide, result, rejoindre, recommencer } = useJoinClass()

// Le focus suit l'écran qui paraît : le titre de l'issue, puis le champ quand on recommence (D17 : jamais <body>).
const saisie = ref(null)
const carteIssue = ref(null)
watch(result, (issue, avant) => {
  if (issue) carteIssue.value?.focaliser()
  else if (avant) saisie.value?.focaliser()
}, { flush: 'post' })
</script>

<style scoped>
.rejoindre {
  display: flex;
  justify-content: center;
  padding: 2.5rem 0;
}

.rejoindre__carte {
  box-sizing: border-box;
  padding: 2.25rem;
  border: 1px solid var(--border-primary);
  border-radius: 1rem;
  background: var(--bg-primary);
  color: var(--text-primary);
}

.join-region {
  margin: 0;
}

@media (max-width: 640px) {
  .rejoindre {
    padding: 0.5rem 0;
  }

  .rejoindre__carte {
    padding: 1.5rem 1.25rem;
  }
}
</style>

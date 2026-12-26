<template>
  <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-500 to-primary-700 px-4">
    <div class="bg-white p-8 rounded-xl shadow-2xl w-full max-w-md text-center">
      <h1 class="text-2xl font-bold text-primary-600 mb-2">{{ titre }}</h1>

      <template v-if="d.etat.value === 'attente'">
        <!-- Rien n'est encore coupé : la page attend le clic (consigne de la superviseure, front#914). -->
        <p class="text-gray-700 mb-6">
          Ce lien coupe uniquement les courriels de rappel envoyés avant vos séances. Vos autres notifications ne
          changent pas.
        </p>
        <button type="button" class="btn-principal" :disabled="d.enCours.value" @click="d.desactiver">
          Désactiver les rappels de séance
        </button>
      </template>

      <template v-else-if="d.etat.value === 'coupes'">
        <p class="text-gray-700 mb-6" role="status">
          Vous ne recevrez plus de courriel avant vos séances. Vos autres notifications ne changent pas, et aucune
          connexion n’a été nécessaire.
        </p>
        <button type="button" class="btn-principal" :disabled="d.enCours.value" @click="d.reactiver">
          Réactiver les rappels
        </button>
      </template>

      <template v-else-if="d.etat.value === 'reactives'">
        <p class="text-gray-700 mb-6" role="status">Vous recevrez de nouveau un courriel avant vos séances.</p>
        <button type="button" class="btn-principal" :disabled="d.enCours.value" @click="d.desactiver">
          Désactiver les rappels de séance
        </button>
      </template>

      <p v-else-if="d.etat.value === 'lienInvalide'" role="alert" class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
        {{ TEXTES_DESABONNEMENT.lienInvalide }}
      </p>
      <p v-else role="alert" class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
        {{ TEXTES_DESABONNEMENT.compteIntrouvable }}
      </p>

      <p v-if="d.erreur.value" role="alert" class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mt-4">
        {{ d.erreur.value }}
      </p>

      <router-link :to="parametres.chemin" class="inline-block mt-6 underline font-semibold text-primary-600">
        {{ parametres.libelle }}
      </router-link>
    </div>
  </div>
</template>

<script setup>
/**
 * La page du lien « Ne plus recevoir les rappels de séance » (lms_backend#1936, décision P9). Publique : ni
 * `requiresAuth`, ni `guest` (même règle que l'activation, #409). Elle n'écrit rien à son ouverture et attend un clic
 * ({@link useDesabonnementParLien}). Vers les Paramètres : ceux du rôle connecté, sinon la connexion.
 */
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { auth } from '@/services/api'
import { hasRole, ROLES } from '@/constants/roles'
import { TEXTES_DESABONNEMENT, useDesabonnementParLien } from '@/composables/useDesabonnementParLien'

defineOptions({ name: 'RappelsDesabonnement' })

const route = useRoute()
const d = useDesabonnementParLien(route.params.compte, route.query)
// FALSIFICATION front#914 : le POST part au chargement de la page (interdit).
onMounted(d.desactiver)

const TITRES = { coupes: 'Rappels de séance désactivés', reactives: 'Rappels de séance réactivés' }
const titre = computed(() => TITRES[d.etat.value] ?? 'Rappels de séance')

/** Les Paramètres du rôle connecté (navigation.js) ; un visiteur sans session va à la connexion. */
const parametres = computed(() => {
  const compte = auth.getUser()
  if (hasRole(compte, ROLES.ETUDIANT)) return { chemin: '/student/settings', libelle: 'Ouvrir mes paramètres' }
  if (hasRole(compte, ROLES.ENSEIGNANT)) return { chemin: '/teacher/settings', libelle: 'Ouvrir mes paramètres' }
  if (hasRole(compte, [ROLES.COORDINATEUR, ROLES.ADMIN])) return { chemin: '/admin/settings', libelle: 'Ouvrir mes paramètres' }
  return { chemin: '/login', libelle: 'Se connecter' }
})
</script>

<style scoped>
.btn-principal {
  width: 100%;
  padding: 0.625rem 1rem;
  border: 0;
  border-radius: 0.5rem;
  background: var(--btn-primary-bg, var(--primary-color));
  color: var(--btn-primary-text);
  font-weight: 600;
  cursor: pointer;
}

.btn-principal:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>

<template>
  <!-- #778 : la page d'accès occupe toute la largeur (gabarit FormPage, variante publique). -->
  <FormPage variante="publique" titre="Choisir un mot de passe" sous-titre="Ce lien ne sert qu'une fois. Aucun mot de passe ne vous a été envoyé.">
    <!-- #788 : à quel compte ce lien ouvre l'accès, lu sur l'aperçu du lien (lms#1883). Dans le bandeau, entre le titre
         et la consigne : il en prend la couleur (un gris y serait illisible sur le bleu). -->
    <template v-if="descriptionDuCompte" #chapeau>
      <p data-test="apercu-compte">{{ descriptionDuCompte }}</p>
    </template>
    <div
      v-if="compteCourant"
      class="bg-yellow-100 border border-yellow-400 text-yellow-800 px-4 py-3 rounded"
      role="status"
    >
      <p>
        Vous êtes connecté en tant que <strong>{{ compteCourant }}</strong>.
        Ce lien concerne un autre compte.
      </p>
      <button type="button" class="underline font-semibold mt-1" @click="seDeconnecter">
        Se déconnecter
      </button>
    </div>

    <p v-if="error && !lienMort" class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
      {{ error }}
    </p>
    <p v-if="notice" class="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded">
      {{ notice }}
    </p>
    <!--
      #614 : un lien mort (410) ou incomplet. Ce lien peut venir de l'administrateur OU de « Mot de passe
      oublié » : le texte du catalogue offre les deux sorties. Le lien suit la règle de « Aller à la connexion »
      (#409) : `/forgot-password` est `guest`, il est masqué tant qu'une session est ouverte.
    -->
    <div v-if="lienMort" role="alert" class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
      <p>{{ ERROR_MESSAGES.gone }}</p>
      <router-link v-if="!compteCourant" to="/forgot-password" class="underline font-semibold">Mot de passe oublié</router-link>
    </div>

    <form v-if="!lienMort && !notice" @submit.prevent="onSubmit">
      <FormGrid :colonnes="2">
        <div>
          <label class="block text-gray-700 mb-2" for="password">Mot de passe</label>
          <input
            id="password"
            v-model="password"
            type="password"
            required
            minlength="8"
            class="w-full px-4 py-2 border rounded-lg text-gray-900 bg-white"
          >
        </div>
        <div>
          <label class="block text-gray-700 mb-2" for="password_confirmation">Confirmation</label>
          <input
            id="password_confirmation"
            v-model="passwordConfirmation"
            type="password"
            required
            minlength="8"
            class="w-full px-4 py-2 border rounded-lg text-gray-900 bg-white"
          >
        </div>
      </FormGrid>
      <div class="mt-6 flex justify-end">
        <button
          type="submit"
          :disabled="loading"
          class="w-full sm:w-auto px-8 bg-primary-600 text-white font-bold py-3 rounded-lg disabled:opacity-50"
        >
          {{ loading ? 'Enregistrement...' : 'Enregistrer' }}
        </button>
      </div>
    </form>
    <!--
      Masqué tant qu'une session est ouverte (#409) : `/login` porte
      `guest: true`, donc le garde y renverrait l'utilisateur vers SON
      tableau de bord (guards.js:33) — un lien qui ne tient pas sa promesse.
      L'état est nouveau : avant #409 un utilisateur authentifié ne voyait
      jamais cet écran. Le bandeau ci-dessus porte la seule sortie utile, et
      ce lien réapparaît dès la déconnexion.
    -->
    <p v-if="!compteCourant" class="text-center">
      <router-link to="/login" class="text-primary-600">Aller à la connexion</router-link>
    </p>
  </FormPage>
</template>

<script setup>
import FormGrid from '@/components/ui/FormGrid.vue'
import FormPage from '@/components/ui/FormPage.vue'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { auth } from '@/services/api'
import { getFullName } from '@/utils/formatters'
import { useActivation } from '@/composables/useActivation'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { getRoleDisplayName } from '@/constants/roles'

const route = useRoute()
const token = typeof route.params.token === 'string' ? route.params.token : ''
const password = ref('')
const passwordConfirmation = ref('')
const { loading, error, notice, lienInvalide, apercu, lireLApercu, submit } = useActivation()

/** « Votre compte enseignant à l'école X. » : le rôle et l'école que le lien ouvre ; rien tant que l'aperçu manque. */
const descriptionDuCompte = computed(() => {
  const role = apercu.value?.role ? getRoleDisplayName(apercu.value.role).toLowerCase() : ''
  if (!role) return ''
  return apercu.value.ecole ? `Votre compte ${role} à l'école ${apercu.value.ecole}.` : `Votre compte ${role}.`
})

// Le jeton part dans le CORPS de l'aperçu, jamais dans une URL d'API (lms#1883).
onMounted(() => { if (token) lireLApercu(token) })
// Incomplet (aucun jeton) ou mort (410) : le même texte, la même sortie, plus de formulaire (#614).
const lienMort = computed(() => !token || lienInvalide.value)

/**
 * Nom du compte DÉJÀ connecté dans ce navigateur, s'il y en a un (#409).
 *
 * Cette page s'ouvre désormais même sous une session existante : le jeton est
 * l'autorisation, pas la session. Mais alors deux identités cohabitent à
 * l'écran, et le silence est trompeur — celui qui pose son mot de passe croit
 * agir sur le compte affiché par le reste de l'application.
 *
 * Le repli nomme la situation plutôt que la personne : un compte sans nom
 * lisible reste un compte tiers, et c'est cela qu'il faut dire.
 */
const compteCourant = computed(() =>
  auth.isAuthenticated() ? getFullName(auth.getUser(), { fallback: 'un autre compte' }) : ''
)

/**
 * `logout()` purge la session SANS naviguer (stores/auth.js:127-146) : la page
 * reste ouverte et le jeton demeure dans l'URL. Rediriger ici le perdrait — il
 * n'est affiché qu'une fois et ne peut pas être réémis.
 */
function seDeconnecter() {
  auth.logout()
}

async function onSubmit() {
  await submit({
    token,
    password: password.value,
    password_confirmation: passwordConfirmation.value,
  })
}
</script>

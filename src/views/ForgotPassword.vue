<template>
  <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-500 to-primary-700">
    <div class="bg-white p-8 rounded-xl shadow-2xl w-full max-w-md">
      <h1 class="text-2xl font-bold text-primary-600 mb-2">{{ textes.titre }}</h1>
      <p class="text-gray-600 mb-6">{{ textes.intro }}</p>

      <p v-if="error" class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
        {{ error }}
      </p>
      <!-- #613 : une information (le ton vient du composable) ne prend pas le vert du succès. -->
      <p
        v-if="notice"
        role="status"
        class="border px-4 py-3 rounded mb-4"
        :class="noticeTone === 'succes' ? 'bg-green-100 border-green-400 text-green-700' : 'bg-blue-100 border-blue-400 text-blue-800'"
      >
        {{ notice }}
      </p>

      <form @submit.prevent="submit">
        <div class="mb-4">
          <label class="block text-gray-700 mb-2" for="institution">Établissement</label>
          <select
            id="institution"
            v-model="slug"
            required
            class="w-full px-4 py-2 border rounded-lg text-gray-900 bg-white"
          >
            <option disabled value="">Sélectionner</option>
            <option v-for="item in institutions" :key="item.slug" :value="item.slug">
              {{ item.name || item.slug }}
            </option>
          </select>
        </div>
        <div class="mb-6">
          <label class="block text-gray-700 mb-2" for="email">Courriel</label>
          <input
            id="email"
            v-model="email"
            type="email"
            required
            class="w-full px-4 py-2 border rounded-lg text-gray-900 bg-white"
          >
        </div>
        <button
          type="submit"
          :disabled="loading"
          class="w-full bg-primary-600 text-white font-bold py-3 rounded-lg disabled:opacity-50"
        >
          {{ loading ? 'Envoi...' : textes.bouton }}
        </button>
      </form>
      <p class="mt-4 text-center">
        <router-link to="/login" class="text-primary-600">Retour à la connexion</router-link>
      </p>
    </div>
  </div>
</template>

<script setup>
/**
 * « Mot de passe oublié », et (#864, C02) son parcours d'activation, « Activer mon compte » (`meta.parcours`) : la MÊME
 * demande au serveur (`POST /auth/forgot-password`), qui envoie un lien d'ACTIVATION à un compte créé par l'école et
 * encore en attente (lms#1883), un lien de réinitialisation sinon. Seuls les textes changent.
 */
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { usePasswordReset } from '@/composables/usePasswordReset'

const PARCOURS = Object.freeze({
  reinitialisation: Object.freeze({
    titre: 'Mot de passe oublié',
    intro: 'Choisissez votre établissement, puis votre adresse.',
    bouton: 'Envoyer le lien',
  }),
  activation: Object.freeze({
    titre: 'Activer mon compte',
    intro: 'Votre établissement a créé votre compte ? Choisissez-le, puis l’adresse à laquelle il vous a invité : un nouveau lien d’activation vous sera envoyé.',
    bouton: 'Recevoir un lien d’activation',
  }),
})
// Hors routeur (montée seule), la page reste « Mot de passe oublié ».
const textes = PARCOURS[useRoute()?.meta?.parcours] ?? PARCOURS.reinitialisation

const slug = ref('')
const email = ref('')
const { loading, error, notice, noticeTone, institutions, loadInstitutions, requestLink } = usePasswordReset()

onMounted(() => {
  loadInstitutions().catch(() => {
    error.value = 'Impossible de charger les établissements.'
  })
})

async function submit() {
  await requestLink(slug.value, email.value)
}
</script>

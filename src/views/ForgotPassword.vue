<template>
  <!-- #778 : la page d'accès occupe toute la largeur (gabarit FormPage, variante publique). -->
  <FormPage variante="publique" titre="Mot de passe oublié" sous-titre="Choisissez votre établissement, puis votre adresse.">
    <p v-if="error" class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
      {{ error }}
    </p>
    <!-- #613 : une information (le ton vient du composable) ne prend pas le vert du succès. -->
    <p
      v-if="notice"
      role="status"
      class="border px-4 py-3 rounded"
      :class="noticeTone === 'succes' ? 'bg-green-100 border-green-400 text-green-700' : 'bg-blue-100 border-blue-400 text-blue-800'"
    >
      {{ notice }}
    </p>

    <form @submit.prevent="submit">
      <FormGrid :colonnes="2">
        <div>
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
        <div>
          <label class="block text-gray-700 mb-2" for="email">Courriel</label>
          <input
            id="email"
            v-model="email"
            type="email"
            required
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
          {{ loading ? 'Envoi...' : 'Envoyer le lien' }}
        </button>
      </div>
    </form>
    <p class="text-center">
      <router-link to="/login" class="text-primary-600">Retour à la connexion</router-link>
    </p>
  </FormPage>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import FormPage from '@/components/ui/FormPage.vue'
import { usePasswordReset } from '@/composables/usePasswordReset'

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

<template>
  <!-- #778 : la page d'accès occupe toute la largeur (gabarit FormPage, variante publique) : la marque en bandeau,
       le formulaire dessous ; identifiant et mot de passe sur deux colonnes en grand écran, une au téléphone. -->
  <FormPage variante="publique" titre="LMS" sous-titre="Connectez-vous à votre compte">
    <!-- Message d'erreur -->
    <div v-if="error" role="alert" class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
      {{ error }}
    </div>

    <!-- Formulaire -->
    <form @submit.prevent="handleLogin">
      <FormGrid :colonnes="2">
        <!-- Username -->
        <div>
          <label class="block text-gray-700 mb-2" for="username">
            Nom d'utilisateur
          </label>
          <input
            id="username"
            v-model="username"
            type="text"
            required
            class="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 text-gray-900 bg-white"
            placeholder="Nom d'utilisateur ou email"
          />
        </div>

        <!-- Mot de passe -->
        <div>
          <label class="block text-gray-700 mb-2" for="password">
            Mot de passe
          </label>
          <div class="relative">
            <input
              id="password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              required
              class="w-full px-4 py-2 pr-11 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 text-gray-900 bg-white"
              placeholder="••••••••"
            />
            <button
              type="button"
              @click="showPassword = !showPassword"
              :aria-label="showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
              :aria-pressed="showPassword"
              class="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-500 hover:text-gray-700 focus:outline-none"
            >
              <i :class="showPassword ? 'fa fa-eye-slash' : 'fa fa-eye'"></i>
            </button>
          </div>
        </div>
      </FormGrid>

      <!-- Bouton de connexion -->
      <div class="mt-6 flex justify-end">
        <button
          type="submit"
          :disabled="loading"
          class="w-full sm:w-auto px-8 bg-primary-600 hover:bg-primary-700 text-white font-bold py-3 rounded-lg transition disabled:opacity-50"
        >
          {{ loading ? 'Connexion...' : 'Se connecter' }}
        </button>
      </div>
    </form>
    <!--
      #788 (lms#1883) : un compte créé par l'école s'active par le lien reçu par courriel. La connexion d'un compte en
      attente reçoit le même refus qu'une adresse inconnue (rien ne révèle qu'il attend) : c'est ici qu'on le dit.
    -->
    <p class="text-center text-gray-600" data-test="premiere-connexion">
      Première connexion ? Utilisez le lien reçu par courriel, ou « Mot de passe oublié » pour en recevoir un nouveau.
    </p>
    <p class="text-center">
      <router-link to="/forgot-password" class="text-primary-600">Mot de passe oublié</router-link>
    </p>
    <p class="text-center">
      <router-link to="/ouvrir-une-ecole" class="text-primary-600">Ouvrir une école</router-link>
    </p>
  </FormPage>
</template>

<script>
import { auth } from '@/services/api'
import FormGrid from '@/components/ui/FormGrid.vue'
import FormPage from '@/components/ui/FormPage.vue'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { messageConnexion } from '@/utils/messageConnexion'
import { getDashboardRoute, isSupradmin, logRoleDecision, hasLmsAccess } from '@/constants/roles'

export default {
  name: 'Login',
  components: { FormGrid, FormPage },
  data() {
    return {
      username: '',
      password: '',
      showPassword: false,
      loading: false,
      error: null,
    }
  },
  methods: {
    async handleLogin() {
      this.loading = true
      this.error = null

      try {
        const response = await auth.login(this.username, this.password)

        if (response.success) {
          const user = response.data.user

          // #221 : compte KLASSCI valide mais SANS accès LMS (parent,
          // serviceTechnique…) → refus EXPLICITE au lieu d'un renvoi muet vers
          // /login (qui ferait croire à un échec). On ferme la session pour ne
          // pas laisser un token sans route accessible.
          if (!hasLmsAccess(user)) {
            logRoleDecision('login_no_lms_access', {})
            auth.logout()
            this.error = "Votre compte n'a pas accès au LMS. Cet espace est réservé aux étudiants, enseignants et personnel pédagogique."
            return
          }

          // Redirection centralisée via le rôle normalisé (#18) — corrige la
          // divergence supradmin (envoyait /admin/dashboard au lieu de /admin/institutions).
          const target = getDashboardRoute(user)

          // Vérification de cohérence SECONDAIRE non bloquante (#18 R7) : le booléen
          // serveur meta.is_supradmin (flux local) n'est qu'un signal de diagnostic ;
          // la décision suit toujours le rôle normalisé.
          const meta = auth.getMeta()
          if (meta && typeof meta.is_supradmin === 'boolean' && meta.is_supradmin !== isSupradmin(user)) {
            logRoleDecision('supradmin_flag_mismatch', { target })
          }

          this.$router.push(target)
        } else {
          this.error = ERROR_MESSAGES.connexionEchouee // D0 : jamais le texte du serveur
        }
      } catch (err) {
        this.error = messageConnexion(err) // D477 : 401, 409, sinon la catégorie
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-500 to-primary-700">
    <div class="bg-white p-8 rounded-xl shadow-2xl w-full max-w-md">
      <!-- Logo -->
      <div class="text-center mb-8">
        <!-- #864 (C01) : le nom du produit, pas un sigle technique. -->
        <h1 class="text-3xl font-bold text-primary-600 mb-2">{{ TITRE_CONNEXION }}</h1>
        <p class="text-gray-600">Connectez-vous à votre compte</p>
      </div>

      <!-- Message d'erreur -->
      <div v-if="error" role="alert" class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
        {{ error }}
      </div>


      <!-- Formulaire -->
      <form @submit.prevent="handleLogin">
        <!-- Username -->
        <div class="mb-4">
          <!-- #864 (C01) : ce que le champ accepte, dit par son libellé. -->
          <label class="block text-gray-700 mb-2" for="username">
            Identifiant ou adresse e-mail
          </label>
          <input
            id="username"
            v-model="username"
            type="text"
            required
            class="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 text-gray-900 bg-white"
            autocomplete="username"
          />
        </div>

        <!-- Mot de passe -->
        <div class="mb-6">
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

        <!--
          #956 (lms_backend#1913, T56, décision du 01/01/2027) : décochée par défaut, la session reste dans l'onglet ;
          cochée, elle est gardée sur cet appareil, entre les onglets et après fermeture. La déconnexion l'efface partout.
        -->
        <div class="mb-6">
          <div class="flex items-center gap-2">
            <input
              id="rester-connecte"
              v-model="resterConnecte"
              type="checkbox"
              aria-describedby="rester-connecte-aide"
              class="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-2 focus:ring-primary-500"
            />
            <label for="rester-connecte" class="text-gray-700">Rester connecté</label>
          </div>
          <p id="rester-connecte-aide" class="mt-1 text-sm text-gray-500">Seulement sur un appareil qui n'est qu'à vous.</p>
        </div>

        <!-- Bouton de connexion -->
        <button
          type="submit"
          :disabled="loading"
          class="w-full bg-primary-600 hover:bg-primary-700 text-white font-bold py-3 rounded-lg transition disabled:opacity-50"
        >
          {{ loading ? 'Connexion...' : 'Se connecter' }}
        </button>
      </form>
      <!--
        #864 (C02) : deux parcours, deux entrées. Un compte créé par l'école s'active par le lien reçu par courriel (#788,
        lms#1883) ; perdu ou échu, « Activer mon compte » en envoie un nouveau. La connexion d'un compte en attente reçoit
        le même refus qu'une adresse inconnue (rien ne révèle qu'il attend) : c'est ici qu'on le dit.
      -->
      <nav class="mt-6 flex flex-col items-center gap-2" aria-label="Accès des membres invités" data-test="acces-membres">
        <router-link to="/activer-mon-compte" class="text-primary-600 font-semibold">Activer mon compte</router-link>
        <router-link to="/forgot-password" class="text-primary-600">Mot de passe oublié</router-link>
      </nav>
      <!-- #864 (C03) : la demande d'une école, visible et à part des entrées des membres invités. -->
      <section class="mt-6 pt-6 border-t border-gray-200 text-center" aria-labelledby="demande-ecole-titre" data-test="demande-espace-ecole">
        <p id="demande-ecole-titre" class="text-gray-600 mb-2">{{ QUESTION_DEMANDE_ECOLE }}</p>
        <router-link to="/ouvrir-une-ecole" class="inline-block px-4 py-2 border border-primary-600 text-primary-600 rounded-lg font-semibold">Demander un espace pour mon école</router-link>
      </section>

    </div>
  </div>
</template>

<script>
import { auth } from '@/services/api'
import { ERROR_MESSAGES } from '@/constants/errorMessages'
import { QUESTION_DEMANDE_ECOLE, TITRE_CONNEXION } from '@/constants/connexion'
import { messageConnexion } from '@/utils/messageConnexion'
import { getDashboardRoute, isSupradmin, logRoleDecision, hasLmsAccess } from '@/constants/roles'

export default {
  name: 'Login',
  // #864 (C01, C03) : les textes qui nomment le produit, lus des constantes (garde OCP).
  setup: () => ({ QUESTION_DEMANDE_ECOLE, TITRE_CONNEXION }),
  data() {
    return {
      username: '',
      password: '',
      showPassword: false,
      resterConnecte: false,
      loading: false,
      error: null,
    }
  },
  methods: {
    async handleLogin() {
      this.loading = true
      this.error = null

      try {
        const response = await auth.login(this.username, this.password, { resterConnecte: this.resterConnecte })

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

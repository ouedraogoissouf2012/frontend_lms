<template>
  <form ref="formulaire" class="compte-creation" novalidate @submit.prevent="creer">
    <div class="creation-entete">
      <h2>Nouvel utilisateur</h2>
      <button type="button" class="creation-fermer" data-test="fermer-nouvel-utilisateur" @click="$emit('fermer')">Fermer</button>
    </div>
    <p class="creation-aide">
      Le compte naît dans votre établissement. La personne reçoit par courriel un lien pour activer son compte et choisir
      elle-même son mot de passe.
    </p>
    <!-- Régions présentes dès le montage : une région ajoutée plus tard n'est pas annoncée. -->
    <p class="creation-erreur" role="alert">{{ erreur }}</p>
    <p class="creation-annonce" role="status" aria-live="polite">{{ annonce }}</p>
    <!-- #787 : l'étape suivante d'un enseignant créé. Le programme d'une classe se règle depuis sa fiche (« Ouvrir la
         classe »), que liste « Classes et codes d'inscription ». -->
    <p v-if="roleCree === ROLES.ENSEIGNANT" class="creation-suite">
      <RouterLink :to="SUITE_ENSEIGNANT.vers">{{ SUITE_ENSEIGNANT.texte }}</RouterLink>
    </p>
    <!-- #788 : aucun courriel ne part ; le lien de secours (réservé à l'administration) est à transmettre à la main. -->
    <div v-if="lienDeSecours" class="creation-champ">
      <label :for="id('lien-secours')">Lien d'activation à transmettre</label>
      <input :id="id('lien-secours')" :value="lienDeSecours" type="text" readonly data-champ="lien-secours" @focus="$event.target.select()">
    </div>

    <!-- #787 : Nom complet et Courriel sur une ligne, le Rôle en dessous avec l'aide du rôle choisi. AUCUN mot de passe
         (#788) : la personne le choisit par son lien d'activation. -->
    <FormGrid :colonnes="2" colonne-min="16rem">
      <ChampFormulaire
        v-for="c in CHAMPS"
        :id="id(c.nom)"
        :key="c.nom"
        :etiquette="c.etiquette"
        :aide="c.nom === 'role' ? aideDuRole : ''"
        :erreur="erreurs[c.nom]"
      >
        <template #default="{ id: idSaisie, decritPar, invalide }">
          <select
            v-if="c.nom === 'role'"
            :id="idSaisie"
            v-model="saisie.role"
            data-champ="role"
            aria-required="true"
            :aria-invalid="invalide ? 'true' : 'false'"
            :aria-describedby="decritPar"
          >
            <option value="" disabled>Choisir un rôle</option>
            <option v-for="r in roles" :key="r" :value="r">{{ getRoleDisplayName(r) }}</option>
          </select>
          <input
            v-else
            :id="idSaisie"
            v-model="saisie[c.nom]"
            :data-champ="c.nom"
            :type="c.type"
            :maxlength="c.max"
            :autocomplete="c.autocomplete"
            aria-required="true"
            :aria-invalid="invalide ? 'true' : 'false'"
            :aria-describedby="decritPar"
          >
        </template>
      </ChampFormulaire>
    </FormGrid>

    <!-- aria-disabled, pas disabled : le bouton cliqué garde le focus clavier. -->
    <button type="submit" class="creation-btn" :aria-disabled="occupe ? 'true' : 'false'">{{ BOUTON }}</button>
  </form>
</template>

<script setup>
/**
 * « Nouvel utilisateur » (#648) : l'admin d'une école autonome crée un compte, `POST /users`. La logique vit dans
 * useCompteCreation. Les rôles offerts sont ceux que l'acteur peut attribuer (rolesAttribuables, miroir de la règle
 * serveur). Émet `cree` (le compte relu du serveur) et `incertain` (la création a pu se faire sans réponse lisible) :
 * dans les deux cas, l'écran relit sa liste.
 *
 * #787 : ouvert en panneau par la page (AdminUsers), il prend le focus sur « Nom complet » et émet `fermer`. Le Rôle
 * porte l'aide du rôle choisi ; un enseignant créé reçoit l'étape suivante.
 */
import { computed, onMounted, ref, useId } from 'vue'
import { RouterLink } from 'vue-router'
import FormGrid from '@/components/ui/FormGrid.vue'
import ChampFormulaire from '@/components/ui/ChampFormulaire.vue'
import { useAuthStore } from '@/stores/auth'
import { ROLES, getRoleDisplayName } from '@/constants/roles'
import { rolesAttribuables } from '@/utils/rolesAttribuables'
import { useCompteCreation } from '@/composables/useCompteCreation'

const emit = defineEmits(['cree', 'incertain', 'fermer'])

// Les bornes sont celles de CreateUserRequest. Les libellés sont recopiés par l'outil E2E (parcours-creation-compte).
const CHAMPS = Object.freeze([
  { nom: 'nom', etiquette: 'Nom complet', type: 'text', max: 255, autocomplete: 'off' },
  { nom: 'courriel', etiquette: 'Courriel', type: 'email', max: 255, autocomplete: 'off' },
  { nom: 'role', etiquette: 'Rôle' },
])

const BOUTON = 'Créer le compte'

/**
 * #787 — ce que chaque rôle peut faire, SANS promettre plus que le serveur : `PermissionsDuRole.php` (lms).
 * - Coordinateur = PERSONNEL + GESTION + ENSEIGNEMENT : ComptesGerer, ClassesGerer, SeancesGerer, AbsencesTraiter,
 *   PilotageConsulter ;
 * - Enseignant = PERSONNEL + ENSEIGNEMENT : ContenusRediger, EvaluationsGerer, SeancesGerer, VisioAnimer, NotesSaisir ;
 * - Étudiant = ELEVE : InscriptionRejoindre, PresencesEmarger, AbsencesJustifier.
 * « Fait l'appel » : GET et PUT /seances/{id}/appel exigent `seances.gerer` (routes/api/lms.php:124-131), que
 * PERSONNEL donne à l'enseignant et au coordinateur ; l'enseignant sur ses séances (le droit sur la séance, par la
 * source de l'école).
 */
const AIDES_DES_ROLES = Object.freeze({
  [ROLES.COORDINATEUR]: 'Gère les comptes, les classes et les séances, fait l’appel, traite les absences et suit le pilotage de l’école.',
  [ROLES.ENSEIGNANT]: 'Rédige ses leçons et ses évaluations, programme et anime ses séances en visio, fait l’appel de ses séances, saisit les notes.',
  [ROLES.ETUDIANT]: 'Rejoint ses classes, émarge aux séances et justifie ses absences.',
})

const SUITE_ENSEIGNANT = Object.freeze({ texte: 'Rattacher cet enseignant à une matière d’une classe', vers: '/admin/enrolment-codes' })

const auth = useAuthStore()
const roles = computed(() => rolesAttribuables(auth.user?.role))

// Un id utilisable en sélecteur CSS, quel que soit le préfixe de useId.
const base = `compte-${useId().replace(/[^\w-]/g, '-')}`
const id = (nom) => `${base}-${nom}`

const formulaire = ref(null)
onMounted(() => formulaire.value?.querySelector('[data-champ="nom"]')?.focus())

const { saisie, erreurs, erreur, annonce, lienDeSecours, occupe, roleCree, creer } = useCompteCreation({
  roles,
  onCree: (compte) => emit('cree', compte),
  onIncertain: () => emit('incertain'),
})

const aideDuRole = computed(() => AIDES_DES_ROLES[saisie.role] ?? 'Choisissez le rôle : ce qu’il permet s’affiche ici.')
</script>

<style scoped>
.compte-creation {
  display: grid;
  gap: var(--spacing-sm);
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  margin-bottom: var(--spacing-lg);
}

.creation-entete {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-md);
}

.compte-creation h2 {
  margin: 0;
  color: var(--text-primary);
}

.creation-fermer {
  padding: var(--spacing-xs) var(--spacing-md);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--text-primary);
  cursor: pointer;
}

.creation-suite {
  margin: 0;
  font-weight: 600;
}

.creation-suite a {
  color: var(--primary-color);
}

.creation-erreur,
.creation-annonce,
.creation-champ-erreur,
.creation-aide {
  margin: 0;
}

.creation-erreur,
.creation-champ-erreur {
  color: var(--color-danger, var(--text-primary));
}

.creation-annonce {
  color: var(--text-primary);
}

/* Le cadre seulement quand il y a un message : la région reste dans l'arbre d'accessibilité (jamais display:none). */
.creation-annonce:not(:empty) {
  padding: var(--spacing-sm) var(--spacing-md);
  border-left: 4px solid var(--color-success);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  font-weight: 600;
}

.creation-aide {
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.creation-champ {
  display: grid;
  gap: var(--spacing-sm);
}

.creation-champ label {
  font-weight: 600;
  color: var(--text-primary);
}

.creation-champ input,
.compte-creation .form-grid input,
.compte-creation .form-grid select {
  box-sizing: border-box;
  inline-size: 100%;
  padding: var(--spacing-sm);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.creation-btn {
  justify-self: start;
  padding: var(--spacing-sm) var(--spacing-lg);
  border-radius: var(--radius-md);
  border: none;
  background: var(--primary-color);
  color: var(--white);
  font-weight: 600;
  cursor: pointer;
}

.creation-btn[aria-disabled='true'] {
  cursor: not-allowed;
  opacity: 0.6;
}
</style>

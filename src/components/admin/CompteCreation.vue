<template>
  <form ref="formulaire" class="compte-creation" :class="{ 'compte-creation--fenetre': enFenetre }" novalidate @submit.prevent="creer">
    <!-- #869 : en fenêtre, la modale porte le titre et la fermeture ; en panneau (#787), le formulaire les porte. -->
    <div v-if="!enFenetre" class="creation-entete">
      <h2>Nouvel utilisateur</h2>
      <button type="button" class="creation-fermer" data-test="fermer-nouvel-utilisateur" @click="$emit('fermer')">Fermer</button>
    </div>
    <!-- #869 (ENS02) : qui l'on ajoute, et à quelle école ; l'invitation part par e-mail. -->
    <p class="creation-aide" data-test="creation-aide">
      {{ phraseDAjout }} La personne reçoit par e-mail une invitation : un lien pour activer son compte et choisir
      elle-même son mot de passe.
    </p>
    <!-- Régions présentes dès le montage : une région ajoutée plus tard n'est pas annoncée. -->
    <p class="creation-erreur" role="alert">{{ erreur }}</p>
    <p class="creation-annonce" role="status" aria-live="polite">{{ annonce }}</p>
    <!-- #869 (ENS03) : après la création d'un enseignant, l'état de l'invitation, celui des affectations, et la suite :
         « Affecter des matières et des classes » ou « Plus tard ». -->
    <CompteCreeeSuite v-if="compteCree && roleCree === ROLES.ENSEIGNANT" :compte="compteCree" @affecter="$emit('affecter', compteCree)" @plus-tard="$emit('fermer')" />
    <!-- #788 : aucun courriel ne part ; le lien de secours (réservé à l'administration) est à transmettre à la main. -->
    <div v-if="lienDeSecours" class="creation-champ">
      <label :for="id('lien-secours')">Lien d'activation à transmettre</label>
      <input :id="id('lien-secours')" :value="lienDeSecours" type="text" readonly data-champ="lien-secours" @focus="$event.target.select()">
    </div>

    <!-- #787 : Nom complet et Courriel sur une ligne, le Rôle en dessous avec l'aide du rôle choisi. AUCUN mot de passe
         (#788) : la personne le choisit par son lien d'activation. -->
    <FormGrid v-if="!(enFenetre && compteCree)" :colonnes="2" colonne-min="16rem">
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

    <!-- aria-disabled, pas disabled : le bouton cliqué garde le focus clavier. #869 : en fenêtre, « Annuler » à côté ;
         après la création, la suite remplace le formulaire et seul « Fermer » reste. -->
    <div class="creation-actions">
      <button v-if="enFenetre" type="button" class="creation-fermer" data-test="annuler-creation" @click="$emit('fermer')">{{ compteCree ? 'Fermer' : 'Annuler' }}</button>
      <button v-if="!(enFenetre && compteCree)" type="submit" class="creation-btn" :aria-disabled="occupe ? 'true' : 'false'">{{ BOUTON }}</button>
    </div>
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
 * porte l'aide du rôle choisi.
 *
 * #869 (recette du 22/12) : `enFenetre` (la modale « Ajouter un enseignant ») ; `roleInitial` présélectionne un rôle,
 * rétabli après chaque création. Un enseignant créé reçoit la suite (CompteCreeeSuite), qui émet `affecter` (le compte).
 */
import { computed, onMounted, ref, useId } from 'vue'
import FormGrid from '@/components/ui/FormGrid.vue'
import ChampFormulaire from '@/components/ui/ChampFormulaire.vue'
import { useAuthStore } from '@/stores/auth'
import { ROLES, getRoleDisplayName } from '@/constants/roles'
import { rolesAttribuables } from '@/utils/rolesAttribuables'
import { useCompteCreation } from '@/composables/useCompteCreation'
import CompteCreeeSuite from '@/components/admin/CompteCreeeSuite.vue'

const props = defineProps({
  roleInitial: { type: String, default: '' },
  enFenetre: { type: Boolean, default: false },
})
const emit = defineEmits(['cree', 'incertain', 'fermer', 'affecter'])

// Les bornes sont celles de CreateUserRequest. Les libellés sont recopiés par l'outil E2E (parcours-creation-compte).
const CHAMPS = Object.freeze([
  { nom: 'nom', etiquette: 'Nom complet', type: 'text', max: 255, autocomplete: 'off' },
  { nom: 'courriel', etiquette: 'Adresse e-mail', type: 'email', max: 255, autocomplete: 'off' },
  { nom: 'role', etiquette: 'Rôle' },
])

const BOUTON = 'Créer le compte et envoyer l’invitation'

/** #869 (ENS02) : qui l'on ajoute, selon le rôle choisi (« apprenant » : décision du 23/12, #872). */
const QUI = Object.freeze({
  [ROLES.COORDINATEUR]: 'un coordinateur',
  [ROLES.ENSEIGNANT]: 'un enseignant',
  [ROLES.ETUDIANT]: 'un apprenant',
})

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

const auth = useAuthStore()
const roles = computed(() => rolesAttribuables(auth.user?.role))

// Un id utilisable en sélecteur CSS, quel que soit le préfixe de useId.
const base = `compte-${useId().replace(/[^\w-]/g, '-')}`
const id = (nom) => `${base}-${nom}`

const formulaire = ref(null)
onMounted(() => formulaire.value?.querySelector('[data-champ="nom"]')?.focus())

const { saisie, erreurs, erreur, annonce, lienDeSecours, occupe, roleCree, compteCree, creer } = useCompteCreation({
  roles,
  roleInitial: props.roleInitial,
  onCree: (compte) => emit('cree', compte),
  onIncertain: () => emit('incertain'),
})

const phraseDAjout = computed(() => `Vous ajoutez ${QUI[saisie.role] ?? 'un compte'} à ${auth.institutionDisplayName || 'votre établissement'}.`)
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

/* #869 : en fenêtre, la modale fait le cadre. */
.compte-creation--fenetre {
  padding: 0;
  border: none;
  margin-bottom: 0;
  background: transparent;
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

.creation-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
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

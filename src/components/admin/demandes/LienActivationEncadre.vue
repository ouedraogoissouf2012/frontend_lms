<template>
  <!-- L'état de l'envoi vit dans une région présente DÈS le montage et jamais masquée ; l'encadré, lui, n'existe
       qu'après une validation (des contrôles n'ont rien à faire dans une région annoncée). -->
  <div class="lien-zone" :class="{ 'lien-box': annonce }">
    <h2 v-if="annonce" ref="titre" class="lien-titre" tabindex="-1">{{ annonce.titre }}</h2>
    <p class="annonce" role="status" aria-live="polite">{{ phrase }}</p>
    <p v-if="alerteDuSuivi" class="lien-alerte" role="alert">{{ alerteDuSuivi }}</p>
    <p v-if="validationEnVol" id="raison-en-vol" class="lien-raison">
      Une validation est en cours : attendez son lien d'activation avant d'en valider une autre.
    </p>
    <template v-if="annonce">
      <div v-if="suiviEpuise" class="lien-suivi">
        <BaseButton variant="secondary" @click="$emit('actualiser')">Actualiser l'état</BaseButton>
      </div>
      <template v-if="lienActivation">
        <p id="lien-libelle" class="lien-libelle" :class="{ 'lien-libelle--secours': annonce.parCourriel }">
          {{ annonce.libelleDuLien }}
        </p>
        <div class="lien-ligne">
          <input
            ref="champLien"
            :value="lienActivation"
            readonly
            class="lien-input"
            aria-label="Lien d'activation"
            aria-describedby="lien-libelle"
          >
          <div class="lien-actions">
            <BaseButton :variant="annonce.parCourriel ? 'secondary' : 'primary'" @click="copier">Copier le lien</BaseButton>
            <BaseButton :variant="annonce.parCourriel ? 'primary' : 'secondary'" @click="$emit('transmis')">
              {{ annonce.bouton }}
            </BaseButton>
          </div>
        </div>
        <p id="raison-validation" class="lien-raison">{{ annonce.raison }}</p>
      </template>
    </template>
  </div>
</template>

<script setup>
/**
 * #779 — l'encadré du lien d'activation, extrait de la page des demandes d'ouverture : le lien est affiché une seule
 * fois, le bouton de fin le ferme, et la copie a deux chemins (#410, #418).
 *
 * #781 — l'encadré dit, dans cet ordre, l'école ouverte, puis l'état RÉEL de l'envoi du lien et l'adresse (lms#1882).
 * Les textes viennent de utils/envoiDuLien, construits sur les champs structurés, jamais sur le message du serveur.
 * Quand un courriel part, le lien n'est que de secours et le bouton dit « Terminer » ; sinon, le lien est la voie à
 * suivre et le bouton dit « J'ai transmis le lien ». Plus d'alarme rouge : rien ne presse quand un courriel part.
 *
 * Les identifiants `raison-en-vol` et `raison-validation` sont lus par le « Valider » d'une carte (aria-describedby).
 */
import { computed, ref, toRef } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { toast } from '@/composables/useToast'
import { annonceDeLaValidation } from '@/utils/envoiDuLien'

const props = defineProps({
  /** Le lien, tant que l'encadré n'est pas fermé ; '' sinon. */
  lienActivation: { type: String, default: '' },
  /** Ce que la validation a produit (useAdminSchoolRequests), `null` sans encadré. */
  validation: { type: Object, default: null },
  /** Le suivi de l'envoi a fait ses quatre lectures, et le courriel est toujours en file (D2). */
  suiviEpuise: { type: Boolean, default: false },
  /** Une relecture demandée a échoué. */
  alerteDuSuivi: { type: String, default: '' },
  /** Une validation est en vol : la raison est affichée, pour le « Valider » qui la cite. */
  validationEnVol: { type: Boolean, default: false },
})
defineEmits(['transmis', 'actualiser'])

const annonce = computed(() => (props.validation ? annonceDeLaValidation(props.validation) : null))
/** Ce que la région de statut lit : l'état de l'envoi, son conseil, et un suivi resté sans réponse. */
const phrase = computed(() => {
  if (!annonce.value) return ''
  const encoreEnFile = props.suiviEpuise && props.validation?.envoi?.etat === 'en_file'
  return [annonce.value.ligne, annonce.value.conseil, encoreEnFile ? "Le courriel est toujours en file d'envoi." : '']
    .filter(Boolean)
    .join(' ')
})

// Le chemin de copie, déplacé tel quel, lit `lienActivation.value` et `champLien.value`.
const lienActivation = toRef(props, 'lienActivation')
const champLien = ref(null)
const titre = ref(null)

/** D17 et #781 (R3) : après une validation, le focus va au titre de l'encadré, là où l'action continue. */
function focaliserTitre() {
  titre.value?.focus()
}
defineExpose({ focaliserTitre })

/**
 * Copie le lien d'activation, et le DIT — dans tous les cas (#410).
 *
 * Ce bouton porte un secret affiché une seule fois, jamais réaffiché, et qui ne
 * peut pas être réémis : `ActivationTokenService::emettre()` n'est appelé qu'à
 * la validation, et le back refuse de rejouer une demande déjà tranchée
 * (`SchoolRequestDecisionService:195`). C'est le pire endroit du produit pour un
 * échec muet — or la version précédente se taisait trois fois : aucune
 * confirmation de succès, un garde qui ne faisait RIEN quand le presse-papier
 * était absent, et un `await` non gardé dont le rejet partait en silence.
 *
 * DEUX chemins de copie, parce qu'un seul ne couvre pas le cas qui nous occupe.
 * Le second n'est pas une consigne donnée à l'utilisateur : il copie vraiment.
 */
async function copier() {
  // Capturé AVANT l'attente : la boîte peut se fermer pendant que le presse-papier répond.
  const lien = lienActivation.value
  if (!lien) return

  const issue = (await ecrireDansLePressePapier(lien)) ? 'copie' : copierParSelection()
  if (issue === 'copie') {
    toast.success('Lien copié : il ne sera plus affiché.')
  } else if (issue === 'selectionne') {
    // La sélection posée par `copierParSelection` demeure : il reste une touche à presser.
    toast.warning('Copie automatique impossible. Le lien est sélectionné : faites Ctrl+C.')
  } else {
    // #418 : le champ a disparu, rien n'est sélectionné. Le dire, sans l'affirmer.
    toast.error("Copie impossible : le lien n'est plus affiché. S'il n'a pas été transmis, il ne peut pas être réaffiché.")
  }
}

/**
 * Chemin moderne. Répond « est-ce copié ? » — et rien d'autre.
 *
 * Deux échecs y convergent : `navigator.clipboard` est absent hors contexte
 * sécurisé (origine `http://`, adresse IP), et `writeText` REJETTE quand la
 * permission est refusée ou que le document n'a pas le focus.
 *
 * @param {string} texte
 * @returns {Promise<boolean>}
 */
async function ecrireDansLePressePapier(texte) {
  if (!navigator.clipboard) return false

  try {
    await navigator.clipboard.writeText(texte)

    return true
  } catch {
    return false
  }
}

/**
 * Chemin de repli : sélectionner le champ, puis `execCommand('copy')`.
 *
 * `execCommand` est déprécié, mais c'est la SEULE voie qui copie encore là où
 * `navigator.clipboard` n'existe pas — et ce cas est réel, pas théorique.
 * MESURÉ dans un Chrome réel sur un contexte non sécurisé (`isSecureContext`
 * faux, `navigator.clipboard` indéfini) : `execCommand('copy')` rend `true`, et
 * un Ctrl+V authentique recolle ensuite le lien au caractère près. Ce n'est donc
 * pas un geste symbolique, le texte atteint bien le presse-papier du système.
 *
 * La sélection est posée AVANT la copie et laissée en place : si `execCommand`
 * échoue à son tour, l'utilisateur n'a plus qu'un Ctrl+C à faire. Le champ est
 * en lecture seule, le sélectionner ne risque aucune modification.
 *
 * @returns {'copie' | 'selectionne' | 'absent'} « absent » : le champ n'existe plus, RIEN
 *   n'est sélectionné (#418 : l'écran affirmait le contraire).
 */
function copierParSelection() {
  const champ = champLien.value
  if (!champ) return 'absent'

  champ.focus()
  champ.select()

  try {
    return document.execCommand('copy') ? 'copie' : 'selectionne'
  } catch {
    return 'selectionne'
  }
}
</script>

<style scoped>
.lien-zone {
  display: grid;
  gap: var(--spacing-sm);
}

.lien-box {
  background: var(--card-bg);
  border: 1px solid var(--border-primary);
  border-inline-start: 4px solid var(--primary-color);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
}

.lien-titre,
.annonce,
.lien-raison,
.lien-libelle,
.lien-alerte {
  margin: 0;
}

.lien-titre {
  font-size: var(--font-size-lg);
  font-weight: 600;
  color: var(--text-primary);
}

.lien-titre:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

.lien-raison {
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
}

.lien-libelle {
  font-weight: 600;
  color: var(--text-primary);
}

/* #781 : quand un courriel part, le lien n'est que de secours — en second plan, sans alarme. */
.lien-libelle--secours {
  font-weight: 400;
  color: var(--text-secondary);
}

.lien-alerte {
  color: var(--error-text);
}

.lien-ligne {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  align-items: center;
}

.lien-input {
  flex: 1 1 20rem;
  min-inline-size: 0;
  padding: var(--spacing-sm);
  color: var(--text-primary);
  background: var(--bg-secondary);
  border: 1px solid var(--border-primary);
  border-radius: var(--radius-md);
  font-family: ui-monospace, monospace;
}

.lien-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}
</style>

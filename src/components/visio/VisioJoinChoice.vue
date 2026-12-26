<template>
  <div class="mode-choix" role="dialog" aria-labelledby="mode-choix-titre">
    <div class="mode-choix__carte">
      <!-- #861 : le contenu défile ; le pied de boutons reste visible, hors de cette zone. -->
      <div class="mode-choix__corps">
        <h2 id="mode-choix-titre" class="mode-choix__titre">Comment souhaitez-vous suivre&nbsp;?</h2>
        <p class="mode-choix__sous-titre">
          Vous pouvez changer d'avis&nbsp;: ce choix sera retenu pour vos prochains cours.
        </p>

        <ul class="mode-choix__liste">
          <li v-for="option in options" :key="option.mode">
            <button
              type="button"
              class="mode-choix__option"
              :class="{ 'mode-choix__option--actif': option.mode === profil.choisi.value }"
              :aria-pressed="option.mode === profil.choisi.value"
              @click="profil.choisir(option.mode)"
            >
              <span class="mode-choix__nom">
                {{ option.nom }}
                <span v-if="option.mode === profil.suggere.value" class="mode-choix__badge">
                  conseillé pour votre connexion
                </span>
              </span>
              <span class="mode-choix__detail">{{ option.detail }}</span>
              <span class="mode-choix__cout">{{ formaterCout(option.mo) }}</span>
            </button>
          </li>
        </ul>

        <p class="mode-choix__note">
          Estimation de la <strong>vidéo reçue</strong> uniquement, calculée depuis les paliers publiés
          par Jitsi. L'audio s'y ajoute&nbsp;; il n'est pas compté ici faute de chiffre officiel.
        </p>

        <VisioConsentFields />
      </div>

      <div class="mode-choix__actions">
        <BaseButton variant="secondary" @click="$emit('annuler')">Ne pas rejoindre</BaseButton>
        <BaseButton variant="primary" @click="confirmer">
          Rejoindre le cours
        </BaseButton>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import VisioConsentFields from '@/components/visio/VisioConsentFields.vue'
import { useNetworkProfile } from '@/composables/useNetworkProfile'
import { useVisioConsent } from '@/composables/useVisioConsent'
import { useAuthStore } from '@/stores/auth'
import { estGestion } from '@/utils/consentementVisio'
import { VISIO_MODES, megaoctetsParHeure } from '@/constants/visioNetwork'

/**
 * Choix du mode reseau AVANT l'entree en salle (#328).
 *
 * ## Pourquoi cet ecran existe
 *
 * #327 a desactive le pre-join natif de Jitsi. C'etait le SEUL endroit ou
 * l'apprenant pouvait couper sa camera avant de depenser sa data. Le retirer
 * sans le remplacer aurait fait payer le silence a l'utilisateur.
 *
 * ## Pourquoi des megaoctets et pas des francs
 *
 * La seule source de prix disponible est une moyenne 2023 tous forfaits
 * confondus : impropre a un affichage utilisateur. Un apprenant convertit
 * lui-meme des megaoctets en fonction de SON forfait ; il ne peut pas
 * dis-convertir un prix faux.
 *
 * L'ordre de grandeur qui donne son sens a ces nombres : l'UIT mesure une
 * consommation mobile reelle d'environ 2 Go par mois dans les economies a
 * faible revenu, tous usages confondus.
 */
const emit = defineEmits(['rejoindre', 'annuler'])

const profil = useNetworkProfile()
const consent = useVisioConsent()

const gestion = estGestion(useAuthStore().currentUser)

/**
 * lms_backend#1926 : la gestion ne modère qu'avec sa Captation, lue par le serveur à l'entrée. Sa fenêtre montre donc le
 * choix du SERVEUR (sans quoi « Rejoindre » déposerait l'état d'un cache vide et retirerait sa Captation), et ce choix
 * est déposé AVANT de rejoindre : VisioRoom refait alors un `join`, dont le jeton le reflète. Pour les autres rôles, rien
 * ne change : le dépôt part sans retenir l'entrée.
 */
onMounted(() => { if (gestion) void consent.rafraichirDepuisServeur() })

async function confirmer() {
  const depot = consent.enregistrer(consent.choix.value)
  if (gestion) await depot
  emit('rejoindre', profil.choisi.value)
}

const options = computed(() => [
  {
    mode: VISIO_MODES.AUDIO,
    nom: 'Audio seul',
    detail: 'Aucune vidéo reçue ni envoyée. Le moins coûteux, et le plus sûr en cas de coupure.',
    mo: megaoctetsParHeure(VISIO_MODES.AUDIO),
  },
  {
    mode: VISIO_MODES.ECONOME,
    nom: 'Économie de données',
    // Honnetete : Jitsi n'offre aucun reglage pour recevoir l'ecran partage en
    // refusant les cameras. On promet UN flux, pas « les diapositives ».
    detail: "Un seul flux vidéo reçu, celui de la personne qui parle ou de l'écran partagé.",
    mo: megaoctetsParHeure(VISIO_MODES.ECONOME),
  },
  {
    mode: VISIO_MODES.COMPLET,
    nom: 'Vidéo complète',
    detail: 'Votre caméra est active et vous recevez plusieurs flux.',
    mo: megaoctetsParHeure(VISIO_MODES.COMPLET),
  },
])

/** 2 Go = enveloppe mensuelle mediane mesuree par l'UIT sur la cible. */
const ENVELOPPE_MENSUELLE_MO = 2048

function formaterCout(mo) {
  if (mo === 0) return 'Aucune vidéo\u00a0: 0 Mo/h'
  const part = Math.round((mo / ENVELOPPE_MENSUELLE_MO) * 100)
  // #859 : français correct, espace insécable avant « % » et « : » (typographie française).
  return `environ ${mo} Mo par heure — ${part}\u00a0% d'une enveloppe de 2 Go`
}
</script>

<style scoped>
/*
 * #861 : tenir dans un téléphone de 390 px, sans coupure.
 * - centrage SÛR (`margin: auto` sur la carte, le voile défile) : un centrage flex déborde des DEUX côtés quand la
 *   carte dépasse, et le bord gauche (ou haut) ainsi coupé ne se rattrape par aucun défilement ;
 * - `100dvh` : la hauteur VISIBLE (barre d'adresse comprise), quand `vh` mesure la plus grande ;
 * - le contenu défile, le pied de boutons reste en vue : « Rejoindre le cours » sans défiler.
 */
.mode-choix {
  position: fixed;
  inset: 0;
  z-index: 9998;
  display: flex;
  padding: 1rem;
  overflow-y: auto;
  background: var(--overlay-bg, rgba(0, 0, 0, 0.6));
}

.mode-choix__carte {
  margin: auto;
  width: 100%;
  min-width: 0;
  max-width: 32rem;
  max-height: calc(100dvh - 2rem);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 10px;
  background: var(--bg-primary);
  color: var(--text-primary);
  border: 1px solid var(--border-primary);
}

.mode-choix__corps {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-wrap: anywhere;
  padding: 1.5rem 1.5rem 0;
}

.mode-choix__titre {
  margin: 0 0 0.25rem;
  font-size: 1.15rem;
}

.mode-choix__sous-titre {
  margin: 0 0 1rem;
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.mode-choix__liste {
  list-style: none;
  margin: 0 0 1rem;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.mode-choix__option {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.75rem;
  text-align: left;
  cursor: pointer;
  border-radius: 8px;
  background: var(--bg-secondary);
  border: 2px solid var(--border-primary);
  color: inherit;
}

.mode-choix__option--actif {
  border-color: var(--primary-color);
}

.mode-choix__nom {
  font-weight: 600;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.mode-choix__badge {
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 500;
  background: var(--color-primary-bg, var(--bg-primary));
  color: var(--primary-color);
  border: 1px solid var(--primary-color);
}

.mode-choix__detail,
.mode-choix__note {
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.mode-choix__cout {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text-primary);
}

.mode-choix__note {
  margin: 0 0 1rem;
}

.mode-choix__actions {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem 1.5rem;
  border-top: 1px solid var(--border-primary);
}

/* Les boutons se partagent la ligne et passent à la ligne au besoin : jamais de débordement à gauche. */
.mode-choix__actions > * {
  flex: 1 1 auto;
}
</style>

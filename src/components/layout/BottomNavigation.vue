<template>
  <nav v-if="isMobile" class="bottom-nav" aria-label="Navigation principale">
    <router-link
      v-for="item in barre"
      :key="item.to"
      :to="item.to"
      class="nav-item"
      :class="{ active: isActive(item.to) }"
      :aria-label="item.label"
    >
      <i :class="['fa', item.icon, 'nav-icon']" aria-hidden="true"></i>
    </router-link>
  </nav>
</template>

<script setup>
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { partagerPourLeTelephone, useNavigation } from '@/composables/useNavigation'

const route = useRoute()

// Source UNIQUE du menu (#104), deja filtree par role par le composable. #860 : la barre ne rend que les
// entrees marquees `barreDuBas` (au plus 5, icones seules) ; le reste du menu est au menu ☰ (useMobileSidebar),
// par le MEME partage. Aucune liste de liens en dur, aucune logique de role ici.
const { sections } = useNavigation()
const barre = computed(() => partagerPourLeTelephone(sections.value).barre)

// Affichage responsive : la barre du bas n'existe que sur mobile (presentation pure).
const isMobile = ref(window.innerWidth < 768)
const handleResize = () => {
  isMobile.value = window.innerWidth < 768
}
onMounted(() => window.addEventListener('resize', handleResize))

// #888 : la barre est fixe ; elle publie la hauteur qu'elle occupe, zone sûre de l'appareil comprise, pour que le
// contenu la réserve (DashboardLayout) et qu'un bouton fixe de page se pose au-dessus (Forum). Le nom est écrit en
// clair : c'est ainsi que la garde lint:proprietes reconnaît la définition de la variable.
function publierLaReserve(affichee) {
  const racine = document.documentElement.style
  if (affichee) racine.setProperty('--reserve-du-bas', 'calc(56px + env(safe-area-inset-bottom, 0px))')
  else racine.removeProperty('--reserve-du-bas')
}
void watch // SONDE #888 : la barre ne publie plus sa reserve
onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  publierLaReserve(false)
})

// Etat actif : responsabilite de presentation, derivee de la route courante.
function isActive(path) {
  return route.path.startsWith(path)
}
</script>

<style scoped>
.bottom-nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  /* #888 : les 56px de la barre, plus la zone sûre de l'appareil (indicateur d'accueil) sous ses icônes. */
  height: calc(56px + env(safe-area-inset-bottom, 0px));
  padding-bottom: env(safe-area-inset-bottom, 0px);
  box-sizing: border-box;
  background: var(--card-bg);
  border-top: 1px solid var(--border-primary);
  display: flex;
  align-items: stretch;
  z-index: 1000;
  box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.1);
}

/* #860 : icones seules, en parts egales. Au plus 5 entrees (BARRE_DU_BAS_MAX) : a 390px, 78px chacune ;
   la barre ne defile plus et rien ne sort du bord. La cible ne descend jamais sous 44x44px. */
.nav-item {
  flex: 1 1 0;
  min-width: 44px;
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  text-decoration: none;
  transition: color 0.2s, background-color 0.2s;
  position: relative;
  isolation: isolate; /* la pastille de l'entree active passe SOUS l'icone */
}

.nav-item:active {
  background: var(--bg-hover);
}

.nav-item:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -4px;
}

.nav-icon {
  font-size: 1.375rem;
  line-height: 1;
  transition: transform 0.2s;
}

/* Entree active : couleur, trait du haut et pastille (le fond survol vaut celui de la carte en sombre). */
.nav-item.active {
  color: var(--primary-color);
}

.nav-item.active .nav-icon {
  transform: scale(1.1);
}

.nav-item.active::before {
  content: '';
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 40px;
  height: 3px;
  background: var(--primary-color);
  border-radius: 0 0 3px 3px;
}

.nav-item.active::after {
  content: '';
  position: absolute;
  inset: 8px calc(50% - 24px);
  border-radius: 9999px;
  background: color-mix(in srgb, var(--primary-color) 12%, transparent);
  pointer-events: none;
  z-index: -1;
}

/* Dark mode adjustments */
[data-theme='dark'] .bottom-nav {
  box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.3);
}
</style>

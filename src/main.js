import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './style.css'
import './assets/styles/themes.css'
import './assets/styles/mobile-responsive.css'
// Icônes auto-hébergées (#279) : Font Awesome + Material Icons (variante « filled »
// = classe .material-icons). Remplacent les CDN externes retirés d'index.html →
// bundlées par Vite dans /assets/ (self), CSP font/style-src 'self'.
import 'font-awesome/css/font-awesome.min.css'
import 'material-icons/iconfont/filled.css'
// #295 : override woff2-only + font-display:swap (APRÈS les CSS vendored, prime).
import './assets/styles/icon-fonts.css'
import { themeKey } from '@/constants/storageKeys'
import { reveal } from '@/directives/reveal'
import { installCspReporter } from '@/utils/cspReporter'
import { stockageActif } from '@/services/stockageDeSession'

// Initialiser le thème AVANT de monter l'application.
// Avant le montage, Pinia n'est pas hydraté : on lit le slug d'institution
// directement dans le stockage de la session (même règle que le store auth, #956) pour
// résoudre la clé thème SCOPÉE, alignée sur useTheme.js (#24, corrige l'ancienne
// clé non scopée). Pas d'import du store auth (évite tout cycle).
const THEME_KEY = themeKey(stockageActif().getItem('institution'))
const DEFAULT_THEME = 'light'

// Récupérer le thème sauvegardé
const getInitialTheme = () => {
  const stored = localStorage.getItem(THEME_KEY)
  if (stored === 'light' || stored === 'dark') {
    return stored
  }
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return DEFAULT_THEME
}

// Appliquer immédiatement le thème
const initialTheme = getInitialTheme()
if (initialTheme === 'dark') {
  document.documentElement.classList.add('dark')
} else {
  document.documentElement.classList.remove('dark')
}
document.documentElement.setAttribute('data-theme', initialTheme)

// #234/#241 : neutraliser TOUS les console.* en production. console.error/warn
// recevaient l'objet erreur axios porteur du token (Authorization) → fuite en
// console prod. Défense d'exécution complétant le strip build-time (vite.config)
// pour couvrir les appels dynamiques et les dépendances. Les erreurs à surfacer
// passent par errorHandler.logError (prod-safe) ou par un toast utilisateur.
if (!import.meta.env.DEV) {
  console.log = () => {}
  console.debug = () => {}
  console.info = () => {}
  console.error = () => {}
  console.warn = () => {}
}

// #297 : collecteur de violations CSP (best-effort). Le neutering console.* prod
// ci-dessus NE masque PAS le log CSP du moteur ; ce collecteur envoie EN PLUS un
// beacon au backend pour observer les violations avant la bascule Report-Only →
// enforce. No-op tant que l'endpoint /csp-report n'existe pas côté backend.
installCspReporter()

const app = createApp(App)

app.use(createPinia())
app.use(router)

// Directive globale d'apparition au défilement (finitions design, accessible).
app.directive('reveal', reveal)

app.mount('#app')

// Masque le splash quand l'app est réellement prête (navigation initiale résolue),
// et NON sur `window.load` (#295) : évite de masquer sur un écran vide ou de
// traîner ~800 ms après l'interactivité. Respecte `prefers-reduced-motion`.
router.isReady().finally(() => {
  const loader = document.getElementById('app-loader')
  if (!loader) return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    loader.remove()
    return
  }
  loader.classList.add('fade-out')
  setTimeout(() => loader.remove(), 500) // = durée de la transition d'opacité (CSS)
})

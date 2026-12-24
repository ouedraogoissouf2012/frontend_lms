import { getCurrentInstance, onUnmounted, ref } from 'vue'
import { REQUETE_GRILLE_TIENT } from '@/constants/grilleCalendrier'

/**
 * #861 — la grille du mois tient-elle dans la fenêtre ? Réactif : suit une rotation ou un redimensionnement.
 *
 * Sans `matchMedia` (jsdom, vieux navigateur), la grille est réputée tenir : rien ne change pour les écrans qui ne
 * savent pas mesurer. L'écouteur est détaché au démontage du composant appelant.
 *
 * @returns {{ grilleTient: import('vue').Ref<boolean> }}
 */
export function useGrilleTient() {
  const grilleTient = ref(true)
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return { grilleTient }

  const mql = window.matchMedia(REQUETE_GRILLE_TIENT)
  grilleTient.value = mql.matches
  const suivre = (event) => { grilleTient.value = event.matches }
  mql.addEventListener('change', suivre)
  if (getCurrentInstance()) onUnmounted(() => mql.removeEventListener('change', suivre))
  return { grilleTient }
}

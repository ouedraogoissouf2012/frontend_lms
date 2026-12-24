import { nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ANCRE_ACTION_VISIO } from '@/utils/ficheDeSeance'

/**
 * #861 — la fiche ouverte depuis l'emploi du temps (`/seances/:id#visio`) amène son bloc d'action au centre de la
 * zone qui défile, UNE fois, dès que la séance est affichée : au téléphone, « Rejoindre le cours » est vu sans que
 * l'utilisateur fasse défiler. C'est l'application qui positionne la fiche ; sans l'ancre, rien ne bouge.
 *
 * Le routeur n'a pas de `scrollBehavior`, et la page défile dans `.content-area`, pas dans la fenêtre : l'ancre est
 * donc lue ici, après le rendu de la séance (chargée à part).
 *
 * @param {import('vue').Ref<boolean>} pret  la séance est chargée et rendue
 */
export function useAncreDeLaFiche(pret) {
  const route = useRoute()
  let fait = false
  watch(pret, async (ok) => {
    if (fait || !ok || route.hash !== `#${ANCRE_ACTION_VISIO}`) return
    await nextTick()
    const bloc = document.getElementById(ANCRE_ACTION_VISIO)
    if (!bloc) return
    fait = true
    bloc.scrollIntoView({ block: 'center' })
  }, { immediate: true })
}

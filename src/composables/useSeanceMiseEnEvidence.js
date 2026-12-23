import { ref, nextTick } from 'vue'

/** Le repère de la carte d'une séance qu'on vient de créer (style global, `style.css`). */
export const CLASSE_EN_EVIDENCE = 'seance-en-evidence'

/**
 * #794 (remarque n° 11) — au retour de la création, la séance créée est MISE EN ÉVIDENCE dans la liste. Sa carte porte
 * le repère, et l'écran défile jusqu'à elle. Le même composable sert les trois écrans qui montent `SeanceCreateAction`
 * (enseignant, coordinateur, gestion). La carte se trouve par `data-seance-id`, que chaque carte porte.
 *
 * Une carte absente de la liste (filtrée par la période, ou sur une autre page) n'est pas cherchée plus loin : rien ne
 * défile, rien n'échoue.
 */
export function useSeanceMiseEnEvidence() {
  const idEnEvidence = ref(null)

  /**
   * @param {?{ id: number|string }} seance la séance créée, ou `null`
   * @param {() => (Promise<unknown>|unknown)} recharger recharge la liste de l'écran ; la carte n'existe qu'après
   */
  async function mettreEnEvidence(seance, recharger) {
    idEnEvidence.value = seance?.id ?? null
    await recharger?.()
    if (idEnEvidence.value === null) return
    await nextTick()
    const carte = document.querySelector(`[data-seance-id="${String(idEnEvidence.value).replace(/"/g, '')}"]`)
    carte?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
  }

  return { idEnEvidence, mettreEnEvidence }
}

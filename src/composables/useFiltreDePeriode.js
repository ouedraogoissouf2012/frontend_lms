import { ref } from 'vue'
import { trainingSessionsService } from '@/services/trainingSessions'

/** Le choix « Toutes les périodes » : aucun filtre. */
export const TOUTES = ''

/** Borne des pages lues (25 périodes par page), comme `usePeriodesRecevables`. */
const PAGES_MAX = 20

/**
 * Le filtre de période des écrans Classes et Séances de la gestion (#707).
 *
 * - Les périodes de l'école sont lues UNE fois, toutes les pages. Par défaut, la période marquée `en_cours`
 *   (lms#1651) est le choix de départ (écran Séances) ; sans elle, `TOUTES` : rien n'est inventé.
 * - `periodeEnCoursParDefaut: false` (écran Classes, #921-a, décision du user du 25/12) : le choix de départ est
 *   `TOUTES`, pour qu'une classe sans période paraisse sans manipulation ; choisir une période reste possible.
 * - Une classe est retenue par sa période (`periode: {id, libelle} | null`, lms#1785) ; une séance, par sa classe,
 *   lue où le serveur la met : `classe.id` (SeanceCalendarProjection). #871 : lire un `classe_id` absent de la carte
 *   vidait l'écran Séances dès qu'une période était « en cours ».
 * - Sans période lisible (école sans période, ou refus), `periodes` reste vide, le sélecteur se cache, et tout est
 *   retenu : un écran n'est jamais vidé par un filtre qu'on ne voit pas.
 *
 * @param {{ periodeEnCoursParDefaut?: boolean }} [options] `false` : départ sur `TOUTES` (écran Classes, #921-a)
 */
export function useFiltreDePeriode({ periodeEnCoursParDefaut = true } = {}) {
  const periodes = ref([])
  const choix = ref(TOUTES)

  async function charger() {
    const lues = []
    try {
      for (let page = 1, derniere = 1; page <= derniere && page <= PAGES_MAX; page += 1) {
        const response = await trainingSessionsService.list(page)
        if (response?.success !== true || !Array.isArray(response.data)) throw new Error('périodes illisibles')
        lues.push(...response.data.filter((p) => Number.isInteger(p?.id)))
        derniere = Number.isInteger(response.meta?.last_page) ? response.meta.last_page : 1
      }
    } catch {
      lues.length = 0
    }
    periodes.value = lues
    const enCours = lues.find((p) => p.en_cours === true)?.id ?? TOUTES
    choix.value = periodeEnCoursParDefaut ? enCours : TOUTES
  }

  /** @param {{ periode?: ?{ id: number } }} classe */
  function classeRetenue(classe) {
    return choix.value === TOUTES || classe?.periode?.id === choix.value
  }

  /**
   * @param {Array<{ classe?: ?{ id?: ?number } }>} seances les cartes de `GET /lms/seances/upcoming`
   * @param {Array<{ id: number, periode?: ?{ id: number } }>} classes
   */
  function seancesRetenues(seances, classes) {
    if (choix.value === TOUTES) return seances
    const deLaPeriode = new Set(classes.filter(classeRetenue).map((c) => c.id))
    return seances.filter((s) => deLaPeriode.has(s.classe?.id))
  }

  return { periodes, choix, charger, classeRetenue, seancesRetenues }
}

import { watch, onBeforeUnmount } from 'vue'
import { envoyerTempsDeChapitre } from '@/services/chapterTime'

/**
 * Sous ce seuil, un segment de lecture n'écrit pas de temps : un chapitre survolé ne vaut pas une requête. Il ne
 * s'applique JAMAIS à l'ouverture, qui s'écrit toujours (#913 D1).
 */
export const SEUIL_TEMPS_SECONDES = 5

/**
 * Ouverture et temps de lecture du chapitre affiché (#913 D1).
 *
 * Règle : l'OUVERTURE d'un chapitre s'écrit toujours, dès son affichage, même lue moins de 5 s (une ligne
 * `chapter_progress` est la définition d'« ouvert »). Le temps se compte par SEGMENTS de lecture visible ; un
 * segment se termine quand on change de chapitre, quand la page est masquée (`visibilitychange`), quand elle est
 * quittée ou l'onglet fermé (`pagehide`), ou au démontage. Le segment terminé est remis à zéro : un `pagehide` qui
 * suit un masquage n'écrit donc rien de plus, et rien n'est jamais compté deux fois. Le temps page masquée ne compte
 * pas ; la lecture reprend quand la page redevient visible (ou est restaurée du cache de navigation).
 *
 * Le temps d'un segment s'écrit sur le chapitre LU pendant ce segment, jamais sur celui qu'on vient d'afficher.
 *
 * @param {() => (number|null|undefined)} idDuChapitreAffiche - l'id du chapitre affiché, nul tant qu'aucun ne l'est
 */
export function useChapterTime(idDuChapitreAffiche) {
  /** Chapitres dont une écriture est partie : leur ouverture est enregistrée. */
  const ecrits = new Set()
  let affiche = null
  let debut = null

  function ecrire(id, secondes) {
    if (envoyerTempsDeChapitre(id, secondes)) ecrits.add(id)
  }

  function secondesDuSegment() {
    return debut === null ? 0 : Math.round((Date.now() - debut) / 1000)
  }

  function demarrerSegment() {
    if (affiche !== null && debut === null && document.visibilityState !== 'hidden') debut = Date.now()
  }

  function terminerSegment() {
    if (affiche === null || debut === null) return
    const secondes = secondesDuSegment()
    debut = null
    // Une ouverture qui n'a pas pu partir (aucun jeton) s'écrit ici, sous le seuil compris.
    if (secondes > SEUIL_TEMPS_SECONDES || !ecrits.has(affiche)) ecrire(affiche, secondes)
  }

  function afficher(id) {
    terminerSegment()
    affiche = id ?? null
    if (affiche === null) return
    if (!ecrits.has(affiche)) ecrire(affiche, 0)
    demarrerSegment()
  }

  /** Validation du chapitre : son temps part avec elle ; le segment repart de zéro pour ne pas le recompter. */
  function repartirDeZero() {
    debut = null
    demarrerSegment()
  }

  function surVisibilite() {
    if (document.visibilityState === 'hidden') terminerSegment()
    else demarrerSegment()
  }

  function surPageshow(event) {
    if (event.persisted) demarrerSegment()
  }

  document.addEventListener('visibilitychange', surVisibilite)
  window.addEventListener('pagehide', terminerSegment)
  window.addEventListener('pageshow', surPageshow)

  watch(idDuChapitreAffiche, afficher, { immediate: true })

  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', surVisibilite)
    window.removeEventListener('pagehide', terminerSegment)
    window.removeEventListener('pageshow', surPageshow)
    terminerSegment()
    affiche = null
  })

  return { secondesDuSegment, repartirDeZero }
}

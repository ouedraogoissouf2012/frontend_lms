/**
 * #913 (F3) : ce que la fiche de classe dit de chaque élément, lu tel que le serveur le rend (lms_backend#1975).
 * Aucun statut n'est recalculé ici : le serveur décide (assiduité, état de l'enregistrement, statut d'une
 * évaluation), le front ne fait que les nommer avec le vocabulaire de l'appli (« enregistrement », « Soumis »,
 * « Corrigé ») et choisir le geste. Une valeur inconnue ne s'affiche pas plutôt que de s'afficher brute.
 *
 * Une puce : `ton` (`info`, `ok`, `err`, `warn`, `mute`, `direct`, `rec`, `rec-off`) et son texte.
 */

const puce = (ton, texte) => Object.freeze({ ton, texte })

const STATUTS_DE_SEANCE = Object.freeze({
  a_venir: puce('info', 'À venir'),
  en_direct: puce('direct', 'En direct'),
  en_cours: puce('info', 'En cours'),
})

/** L'assiduité de l'apprenant à une séance terminée ; `null` (école KLASSCI, personnel) : la séance est terminée. */
const ASSIDUITES = Object.freeze({
  suivie: puce('ok', 'Suivie'),
  manquee: puce('err', 'Manquée'),
  non_suivie: puce('mute', 'Non suivie'),
  justifiee: puce('info', 'Absence justifiée'),
})

const ENREGISTREMENTS = Object.freeze({
  disponible: puce('rec', 'Enregistrement disponible'),
  non_diffuse: puce('rec-off', 'Non diffusé'),
  reserve_aux_presents: puce('rec-off', 'Réservé aux présents'),
  en_preparation: puce('mute', 'Enregistrement en préparation'),
})

/** Pourquoi un enregistrement est masqué, dit à l'apprenant sans lien mort. */
export const RAISONS_DU_MASQUAGE = Object.freeze({
  non_diffuse: 'L’enseignant n’a pas accordé la diffusion de ses enregistrements.',
  reserve_aux_presents: 'Cet enregistrement est réservé aux apprenants présents à la séance.',
})

/** @returns {{ ton: string, texte: string }[]} */
export function pucesDeSeance(seance) {
  const puces = []
  if (seance?.statut === 'terminee') {
    puces.push(ASSIDUITES[seance.assiduite] ?? puce('mute', 'Terminée'))
  } else if (STATUTS_DE_SEANCE[seance?.statut]) {
    puces.push(STATUTS_DE_SEANCE[seance.statut])
  }
  const enregistrement = ENREGISTREMENTS[seance?.enregistrement?.etat]
  if (enregistrement) puces.push(enregistrement)
  return puces
}

/** La raison d'un enregistrement masqué, ou `null`. */
export const raisonDuMasquage = (seance) => RAISONS_DU_MASQUAGE[seance?.enregistrement?.etat] ?? null

/** Le lien vers l'enregistrement : la leçon, ouverte sur SON chapitre (`?chapitre=`) ; `null` sans les deux. */
export function lienDeLEnregistrement(enregistrement) {
  if (enregistrement?.etat !== 'disponible') return null
  const { lecon_id: lecon, chapitre_id: chapitre } = enregistrement
  if (!Number.isInteger(lecon) || !Number.isInteger(chapitre)) return null
  return { name: 'lesson-details', params: { id: String(lecon) }, query: { chapitre: String(chapitre) } }
}

const ficheDeSeance = (seance) => ({ name: 'seance-details', params: { id: String(seance.id) } })

/**
 * Le geste d'une séance pour l'apprenant : rejoindre la séance en direct (par sa fiche, qui porte le parcours
 * d'entrée), ouvrir l'enregistrement, ou consulter la fiche d'une séance à venir.
 * `accent` : le geste à faire d'abord (séance manquée dont l'enregistrement n'a pas été ouvert).
 * @returns {{ genre: string, texte: string, to: object, accent: boolean } | null}
 */
export function gesteDeSeance(seance) {
  if (!Number.isInteger(seance?.id)) return null
  if (seance.statut === 'en_direct') return { genre: 'rejoindre', texte: 'Rejoindre la visio', to: ficheDeSeance(seance), accent: true }
  const lien = lienDeLEnregistrement(seance.enregistrement)
  if (lien) {
    const ouvert = seance.enregistrement.ouvert === true
    return {
      genre: 'enregistrement',
      texte: ouvert ? 'Revoir l’enregistrement' : 'Voir l’enregistrement',
      to: lien,
      accent: seance.assiduite === 'manquee' && !ouvert,
    }
  }
  if (seance.statut === 'a_venir' || seance.statut === 'en_cours') {
    return { genre: 'fiche', texte: 'Fiche de séance', to: ficheDeSeance(seance), accent: false }
  }
  return null
}

/** « 12,5/20 » : une note sur 20, au centième, à la virgule. */
export const noteSurVingt = (n) => `${String(Math.round(n * 100) / 100).replace('.', ',')}/20`

const STATUTS_D_EVALUATION = Object.freeze({
  a_venir: puce('info', 'À venir'),
  a_faire: puce('warn', 'À faire'),
  en_cours: puce('info', 'En cours'),
  soumis: puce('info', 'Soumis'),
  corrige: puce('ok', 'Corrigé'),
  manquee: puce('err', 'Manquée'),
  terminee: puce('mute', 'Terminée'),
})

/** @returns {{ ton: string, texte: string }[]} */
export function pucesDEvaluation(evaluation) {
  const statut = STATUTS_D_EVALUATION[evaluation?.statut]
  if (!statut) return []
  if (evaluation.statut === 'corrige' && typeof evaluation.note_sur_20 === 'number') {
    return [puce('ok', `Corrigé · ${noteSurVingt(evaluation.note_sur_20)}`)]
  }
  return [statut]
}

/**
 * Le geste d'une évaluation pour l'apprenant : la commencer (en ligne, ouverte, sans copie) ou lire sa correction.
 * « Commencer » n'a pas d'adresse : il passe par la seule porte de démarrage (`useStartEvaluation`), qui crée la copie
 * sur le serveur avant d'ouvrir la page de passage et dit le motif d'un refus.
 */
export function gesteDEvaluation(evaluation) {
  if (!Number.isInteger(evaluation?.id)) return null
  const id = String(evaluation.id)
  if (evaluation.statut === 'a_faire' && evaluation.en_ligne === true) {
    return { genre: 'commencer', texte: 'Commencer', to: null, accent: true }
  }
  if (evaluation.statut === 'corrige') {
    return { genre: 'correction', texte: 'Voir la correction', to: { name: 'EvaluationResults', params: { id } }, accent: false }
  }
  return null
}

/** Un élément manqué : une séance que l'apprenant devait suivre et n'a pas suivie, ou une évaluation manquée. */
export function estManque(element) {
  return element?.genre === 'seance' ? element.assiduite === 'manquee' : element?.statut === 'manquee'
}

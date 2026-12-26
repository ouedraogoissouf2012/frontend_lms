import { toId } from '@/utils/toId'
import { getEnseignantClassesCount } from '@/utils/enseignants'

/**
 * #869 (recette du 22/12, ENS05 à ENS08) — les affectations d'un enseignant, en logique PURE.
 *
 * Une affectation est un COUPLE (matière, classe) : l'enseignant assure cette matière dans cette classe. C'est la ligne
 * `classe_matiere` du serveur (`enseignant_id`), lue par `/lms/enseignants?with_details=true` sur chaque matière de
 * l'enseignant (`matieres[].classes[]`). Deux listes indépendantes de matières et de classes feraient croire qu'il
 * assure chaque matière dans chaque classe (recette, p. 21) : tout ici raisonne par couple.
 *
 * Les ids sont normalisés par `toId` (chaînes) pour comparer ; le service les rend entiers à l'envoi.
 */

const objets = (valeur) => (Array.isArray(valeur) ? valeur.filter((x) => x && typeof x === 'object') : [])

/** La clé d'un couple, unique : une matière dans une classe. */
export const cleDuCouple = (matiereId, classeId) => `${toId(matiereId)}:${toId(classeId)}`

/** Le mot accordé à son nombre (« 1 classe », « 2 classes », « 0 matière ») ; un nombre inconnu prend le pluriel. */
export function accorder(n, singulier, pluriel = `${singulier}s`) {
  return Number.isFinite(n) && n <= 1 ? singulier : pluriel
}

/** Le nombre et son mot accordé : « 3 matières », « 1 classe ». */
export const compter = (n, singulier, pluriel) => `${n} ${accorder(n, singulier, pluriel)}`

/**
 * Les couples d'un enseignant, sans doublon, dans l'ordre de ses matières puis de leurs classes.
 * @returns {Array<{ matiereId: string, classeId: string }>}
 */
export function couplesDe(enseignant) {
  const vus = new Set()
  const couples = []
  for (const matiere of objets(enseignant?.matieres)) {
    const matiereId = toId(matiere.id)
    if (!matiereId) continue
    for (const classe of objets(matiere.classes)) {
      const classeId = toId(classe.id)
      const cle = cleDuCouple(matiereId, classeId)
      if (!classeId || vus.has(cle)) continue
      vus.add(cle)
      couples.push({ matiereId, classeId })
    }
  }
  return couples
}

/**
 * ENS08 : le résumé d'une carte, dit UNE fois — « 3 matières · 1 classe » —, ou « Aucune affectation ». Les comptes
 * sont ceux des compteurs de la page (`getEnseignantClassesCount` : classes DISTINCTES, ou le total de KLASSCI).
 */
export function resumeDesAffectations(enseignant) {
  const matieres = objets(enseignant?.matieres).length
  const classes = getEnseignantClassesCount(enseignant)
  if (matieres === 0 && classes === 0) return 'Aucune affectation'
  return `${compter(matieres, 'matière')} · ${compter(classes, 'classe')}`
}

/**
 * Qui assure chaque couple, d'après la liste de TOUS les enseignants : une affectation nouvelle REMPLACE son titulaire
 * (le serveur écrit par `syncWithoutDetaching`), et l'écran doit le dire avant de valider.
 * @returns {Map<string, { id: string, nom: string }>}
 */
export function titulairesDesCouples(enseignants) {
  const titulaires = new Map()
  for (const enseignant of objets(enseignants)) {
    const nom = [enseignant.nom || enseignant.name, enseignant.prenom].filter(Boolean).join(' ')
    for (const { matiereId, classeId } of couplesDe(enseignant)) {
      titulaires.set(cleDuCouple(matiereId, classeId), { id: toId(enseignant.id), nom })
    }
  }
  return titulaires
}

/** Le brouillon de départ : une ligne par matière de l'enseignant, avec ses classes. */
export function lignesDe(enseignant) {
  const lignes = []
  for (const { matiereId, classeId } of couplesDe(enseignant)) {
    const ligne = lignes.find((l) => l.matiereId === matiereId)
    if (ligne) ligne.classes.push(classeId)
    else lignes.push({ matiereId, classes: [classeId] })
  }
  return lignes
}

/** Les couples d'un brouillon (une ligne sans classe n'en porte aucun). */
export function couplesDesLignes(lignes) {
  return objets(lignes).flatMap((l) => [...new Set(l.classes ?? [])].map((classeId) => ({ matiereId: toId(l.matiereId), classeId: toId(classeId) })))
}

/**
 * Ce que la validation enverra : les couples AJOUTÉS (absents au départ) et RETIRÉS (présents au départ, décochés).
 * Un couple présent des deux côtés ne part pas : valider deux fois ne crée aucun doublon.
 * @returns {{ ajouts: Array<{ matiereId: string, classeId: string }>, retraits: Array<{ matiereId: string, classeId: string }> }}
 */
export function changements(couplesInitiaux, lignes) {
  const avant = new Map(objets(couplesInitiaux).map((c) => [cleDuCouple(c.matiereId, c.classeId), c]))
  const apres = new Map(couplesDesLignes(lignes).map((c) => [cleDuCouple(c.matiereId, c.classeId), c]))
  return {
    ajouts: [...apres].filter(([cle]) => !avant.has(cle)).map(([, c]) => c),
    retraits: [...avant].filter(([cle]) => !apres.has(cle)).map(([, c]) => c),
  }
}

/**
 * Le bouton qui valide NOMME l'action (ENS06) : « Affecter la matière », « Affecter les 3 matières » quand on ne fait
 * qu'ajouter, sinon « Enregistrer les affectations ».
 */
export function libelleDeConfirmation({ ajouts = [], retraits = [] } = {}) {
  if (ajouts.length === 0 || retraits.length > 0) return 'Enregistrer les affectations'
  const matieres = new Set(ajouts.map((c) => c.matiereId)).size
  return matieres === 1 ? 'Affecter la matière' : `Affecter les ${matieres} matières`
}

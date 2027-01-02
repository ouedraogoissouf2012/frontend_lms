/**
 * #913 (F5a) : ce que la fiche de classe dit au PERSONNEL de chaque ligne, lu dans la clé `chiffres` du serveur
 * (lms_backend#1983) et jamais recalculé.
 *
 * - `chiffres` est rendu à la gestion sur toutes les lignes, au formateur sur SES lignes seulement (règles serveur
 *   `teacherOwns` pour une séance, `AuteurDeLEvaluation` pour une évaluation), `null` sinon. « Mes séances » est donc
 *   cette règle, lue telle quelle : jamais une comparaison de noms faite ici.
 * - La présence est dite en nombres (« 27 présents sur 31 »), sans pourcentage : le taux de présence est une règle du
 *   serveur (`TauxDePresence`, où une absence justifiée ne compte pas), que le front ne refait pas.
 * - École KLASSCI : `presents` et `absents` valent `null` (le LMS n'y lit aucune présence) : rien n'est affiché, jamais
 *   « 0 ».
 */
import { heureDansLeFuseau, jourCourt, jourDansLeFuseau } from './ficheDeClasseTemps'
import { noteSurVingt } from './ficheDeClasseStatuts'

const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`
const entier = (v) => Number.isInteger(v)
const quand = (instant, fuseau) => `${jourCourt(jourDansLeFuseau(instant, fuseau))} à ${heureDansLeFuseau(instant, fuseau)}`

/** Les deux portées de l'enseignant, « Mes séances » d'abord (sa vue par défaut). */
export const PORTEES = Object.freeze([
  Object.freeze({ valeur: 'miennes', libelle: 'Mes séances' }),
  Object.freeze({ valeur: 'classe', libelle: 'Toute la classe' }),
])

/** Pour le lecteur `formateur` : la ligne est la sienne quand le serveur lui en rend les chiffres. */
export const estAMoi = (element) => element?.chiffres != null

export const passeLaPortee = (element, portee) => portee !== 'miennes' || estAMoi(element)

export const MENTION_RESERVEE = 'Chiffres réservés à son enseignant'

/** La ligne d'un collègue, lue par le formateur : ses chiffres ne lui sont pas rendus. */
export const reserveeAuCollegue = (element, lecteur) => lecteur === 'formateur' && !estAMoi(element)

function coupures(coupes) {
  return coupes === 1 ? '1 apprenant a coupé ses rappels' : `${coupes} apprenants ont coupé leurs rappels`
}

function rappels(r, fuseau) {
  const envois = Array.isArray(r?.envois) ? r.envois : []
  const coupes = entier(r?.coupes) ? r.coupes : 0
  if (!envois.length && !coupes) return null
  const envoyes = envois.length
    ? `Rappels envoyés à ${pluriel(r.destinataires, 'apprenant', 'apprenants')} : ${envois.map((e) => quand(e.envoye_le, fuseau)).join(', ')}`
    : 'Aucun rappel envoyé'
  return coupes ? `${envoyes} · ${coupures(coupes)}` : envoyes
}

/**
 * Les chiffres d'une séance, dans l'ordre de lecture : connectés (en direct), présents (terminée, école autonome),
 * « ouvert par » (enregistrement disponible), rappels.
 * @returns {{ cle: string, texte: string }[]}
 */
export function chiffresDeSeance(seance, fuseau) {
  const c = seance?.chiffres
  if (!c) return []
  const lignes = []
  if (entier(c.connectes)) lignes.push({ cle: 'connectes', texte: `${pluriel(c.connectes, 'connecté', 'connectés')} sur ${c.effectif}` })
  if (entier(c.presents)) {
    const facultative = seance.facultative === true ? ' (séance facultative)' : ''
    lignes.push({ cle: 'presents', texte: `${pluriel(c.presents, 'présent', 'présents')} sur ${c.effectif}${facultative}` })
  }
  if (entier(c.ouvert_par)) {
    const absents = Array.isArray(c.absents) ? c.absents : []
    const ouverts = absents.filter((a) => a.ouvert_le).length
    const dont = absents.length ? `, dont ${ouverts} ${ouverts > 1 ? 'absents' : 'absent'} sur ${absents.length}` : ''
    lignes.push({ cle: 'ouverture', texte: `Enregistrement ouvert par ${pluriel(c.ouvert_par, 'apprenant', 'apprenants')}${dont}` })
  }
  const r = rappels(c.rappels, fuseau)
  if (r) lignes.push({ cle: 'rappels', texte: r })
  return lignes
}

/**
 * Les absents d'une séance (absences justifiées comprises), ou `null` (aucune liste : école KLASSCI, séance
 * facultative, à venir, ligne d'un collègue). `ouverture` n'est dite que si un enregistrement est disponible.
 */
export function absentsDeLaSeance(seance, fuseau) {
  const c = seance?.chiffres
  if (!c || !Array.isArray(c.absents)) return null
  const disponible = entier(c.ouvert_par)
  return c.absents.map((a) => ({
    id: a.id,
    nom: a.nom,
    justifiee: a.justifiee === true,
    ouvert: Boolean(a.ouvert_le),
    ouverture: disponible ? (a.ouvert_le ? `ouvert le ${jourCourt(jourDansLeFuseau(a.ouvert_le, fuseau))}` : 'pas encore ouvert') : null,
  }))
}

export function titreDesAbsents(seance) {
  const n = seance?.chiffres?.absents?.length ?? 0
  return entier(seance?.chiffres?.ouvert_par) ? `Absents (${n}) : qui a ouvert l’enregistrement` : `Absents (${n})`
}

/**
 * Les chiffres d'une évaluation : copies rendues sur l'effectif, à corriger, moyenne des copies corrigées.
 * @returns {{ cle: string, texte: string }[]}
 */
export function chiffresDEvaluation(evaluation) {
  const c = evaluation?.chiffres
  if (!c) return []
  const lignes = [{ cle: 'rendus', texte: `${c.rendus} ${c.rendus > 1 ? 'copies rendues' : 'copie rendue'} sur ${c.effectif}` }]
  if (c.a_corriger > 0) lignes.push({ cle: 'a_corriger', texte: `${c.a_corriger} à corriger` })
  if (typeof c.moyenne_sur_20 === 'number') lignes.push({ cle: 'moyenne', texte: `Moyenne ${noteSurVingt(c.moyenne_sur_20)}` })
  return lignes
}

const ficheDeSeance = (seance) => ({ name: 'seance-details', params: { id: String(seance.id) } })

/**
 * Le geste du personnel sur une ligne. Séance : « Rejoindre la visio » en direct, « Fiche de séance » sinon (la fiche
 * porte l'appel et l'entrée en visio). Évaluation : « Corriger (n) » pour le formateur seul (la page de correction est
 * réservée à l'enseignant). Rien sur la ligne d'un collègue. Jamais une page d'apprenant.
 * @returns {{ genre: string, texte: string, to: object, accent: boolean } | null}
 */
export function gesteDuPersonnel(element, lecteur) {
  if (!Number.isInteger(element?.id) || reserveeAuCollegue(element, lecteur)) return null
  if (element.genre === 'seance') {
    return element.statut === 'en_direct'
      ? { genre: 'rejoindre', texte: 'Rejoindre la visio', to: ficheDeSeance(element), accent: true }
      : { genre: 'fiche', texte: 'Fiche de séance', to: ficheDeSeance(element), accent: false }
  }
  const aCorriger = element.chiffres?.a_corriger
  if (lecteur !== 'formateur' || element.en_ligne !== true || !(aCorriger > 0)) return null
  return { genre: 'corriger', texte: `Corriger (${aCorriger})`, to: { name: 'EvaluationCorrections', params: { id: String(element.id) } }, accent: true }
}

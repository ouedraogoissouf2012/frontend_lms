import { estManque } from './ficheDeClasseStatuts'

/**
 * #913 (F3) : le programme semaine par semaine, tel que le serveur le range (lms_backend#1975 : chaque semaine de
 * la plage, même vide, du lundi au dimanche, dans le fuseau de l'école). Ici, seulement ce qui se lit : l'état d'une
 * semaine par rapport au jour de l'école, l'ordre des éléments, le résumé d'une semaine repliée, les manques, la
 * charge dite en clair. Fonctions pures : le jour de l'école (`aujourdhui`, « AAAA-MM-JJ ») est un argument.
 */

/** `terminee`, `en_cours` ou `a_venir`, par rapport au jour de l'école. */
export function etatDeLaSemaine(semaine, aujourdhui) {
  if (semaine.fin < aujourdhui) return 'terminee'
  return semaine.debut <= aujourdhui ? 'en_cours' : 'a_venir'
}

/** Séances et évaluations d'une semaine, dans l'ordre du temps ; chaque élément porte son `genre` et son `instant`. */
export function elementsDeLaSemaine(semaine) {
  const seances = (semaine.seances ?? []).map((s) => ({ ...s, genre: 'seance', instant: s.debut }))
  const evaluations = (semaine.evaluations ?? []).map((e) => ({ ...e, genre: 'evaluation', instant: e.ouverture }))
  return [...seances, ...evaluations].sort((a, b) => Date.parse(a.instant) - Date.parse(b.instant) || a.genre.localeCompare(b.genre))
}

export const FILTRES = Object.freeze([
  Object.freeze({ valeur: 'tout', libelle: 'Tout' }),
  Object.freeze({ valeur: 'seances', libelle: 'Séances' }),
  Object.freeze({ valeur: 'evaluations', libelle: 'Évaluations' }),
  Object.freeze({ valeur: 'facultatif', libelle: 'Facultatif' }),
])

/** L'élément passe-t-il le filtre du programme ? Un filtre inconnu laisse tout passer. */
export function passeLeFiltre(element, filtre) {
  if (filtre === 'seances') return element.genre === 'seance'
  if (filtre === 'evaluations') return element.genre === 'evaluation'
  if (filtre === 'facultatif') return element.genre === 'seance' && element.facultative === true
  return true
}

const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`

/** Le statut d'une évaluation dans le résumé : [au singulier, au pluriel]. */
const EVALUATIONS_DITES = Object.freeze({
  a_venir: ['à venir', 'à venir'],
  a_faire: ['à faire', 'à faire'],
  en_cours: ['en cours', 'en cours'],
  soumis: ['soumise', 'soumises'],
  corrige: ['corrigée', 'corrigées'],
  manquee: ['manquée', 'manquées'],
  terminee: ['terminée', 'terminées'],
})

/** « 3 séances, 2 suivies, 1 manquée, 1 facultative, 1 évaluation à faire » ; « Rien de prévu » pour une semaine vide. */
export function resumeDeLaSemaine(elements) {
  const seances = elements.filter((e) => e.genre === 'seance' && e.facultative !== true)
  const facultatives = elements.filter((e) => e.genre === 'seance' && e.facultative === true)
  const evaluations = elements.filter((e) => e.genre === 'evaluation')
  if (!seances.length && !facultatives.length && !evaluations.length) return 'Rien de prévu'
  const parties = []
  if (seances.length) parties.push(pluriel(seances.length, 'séance', 'séances'))
  const suivies = seances.filter((s) => s.assiduite === 'suivie').length
  const manquees = seances.filter((s) => s.assiduite === 'manquee').length
  const enDirect = seances.filter((s) => s.statut === 'en_direct').length
  if (suivies) parties.push(pluriel(suivies, 'suivie', 'suivies'))
  if (manquees) parties.push(pluriel(manquees, 'manquée', 'manquées'))
  if (enDirect) parties.push(`${enDirect} en direct`)
  if (facultatives.length) parties.push(pluriel(facultatives.length, 'facultative', 'facultatives'))
  const parStatut = new Map()
  for (const e of evaluations) parStatut.set(e.statut, (parStatut.get(e.statut) ?? 0) + 1)
  for (const [statut, n] of parStatut) {
    const dit = EVALUATIONS_DITES[statut]
    parties.push(`${pluriel(n, 'évaluation', 'évaluations')}${dit ? ` ${dit[n > 1 ? 1 : 0]}` : ''}`)
  }
  return parties.join(', ')
}

/** Le nombre d'éléments manqués d'une semaine (gardé visible quand la semaine est repliée). */
export const manquesDeLaSemaine = (elements) => elements.filter(estManque).length

/** « Ce que vous avez manqué » : les éléments manqués de la plage, du plus récent au plus ancien. */
export function manquesDeLaFiche(semaines) {
  return semaines.flatMap(elementsDeLaSemaine).filter(estManque).reverse()
}

const bloc = (genre, vides) => ({ genre, du: vides[0].semaine.debut, au: vides.at(-1).semaine.fin, nombre: vides.length })
const videA = (etat) => (l) => l.etat === etat && l.elements.length === 0

/**
 * Les semaines à afficher : chacune avec son état et ses éléments. Jamais une suite de cartes vides : les semaines
 * TERMINÉES vides qui ouvrent la plage se regroupent en un bloc (`plus-tot`), les semaines À VENIR vides qui la
 * terminent en un autre (`plus-tard`, « le programme s'affiche au fur et à mesure »). Une seule reste une semaine.
 * @returns {({ genre: 'semaine', semaine: object, etat: string, elements: object[] } | { genre: 'plus-tot'|'plus-tard', du: string, au: string, nombre: number })[]}
 */
export function semainesAAfficher(semaines, aujourdhui) {
  const lues = semaines.map((semaine) => ({ genre: 'semaine', semaine, etat: etatDeLaSemaine(semaine, aujourdhui), elements: elementsDeLaSemaine(semaine) }))
  let debut = 0
  while (debut < lues.length && videA('terminee')(lues[debut])) debut++
  let fin = lues.length
  while (fin > debut && videA('a_venir')(lues[fin - 1])) fin--
  const avant = lues.slice(0, debut)
  const apres = lues.slice(fin)
  return [
    ...(avant.length > 1 ? [bloc('plus-tot', avant)] : avant),
    ...lues.slice(debut, fin),
    ...(apres.length > 1 ? [bloc('plus-tard', apres)] : apres),
  ]
}

/** La séance à la une : celle en direct, sinon la prochaine à venir ; `null` sans l'une ni l'autre. */
export function seanceALaUne(semaines) {
  const seances = semaines.flatMap((s) => s.seances ?? []).sort((a, b) => Date.parse(a.debut) - Date.parse(b.debut))
  const direct = seances.find((s) => s.statut === 'en_direct')
  if (direct) return { genre: 'direct', seance: direct, ensuite: seances.find((s) => s.statut === 'a_venir') ?? null }
  const prochaine = seances.find((s) => s.statut === 'a_venir')
  return prochaine ? { genre: 'prochaine', seance: prochaine, ensuite: null } : null
}

const JOUR_MS = 86400000
/** Le lundi de la semaine d'une date du calendrier, en millisecondes UTC. */
function lundi(jour) {
  const t = Date.parse(`${jour}T00:00:00Z`)
  return t - ((new Date(t).getUTCDay() + 6) % 7) * JOUR_MS
}

/**
 * « Semaine 3 sur 12 » d'une sous-période : le rang de la semaine du jour de l'école, et le nombre de semaines (du
 * lundi de son début au dimanche de sa fin). `null` sans sous-période (école KLASSCI) ou hors de ses dates.
 */
export function semaineDeLaPeriode(sousPeriode, aujourdhui) {
  if (!sousPeriode?.debut || !sousPeriode?.fin || aujourdhui < sousPeriode.debut || aujourdhui > sousPeriode.fin) return null
  const premier = lundi(sousPeriode.debut)
  const total = Math.round((lundi(sousPeriode.fin) - premier) / (7 * JOUR_MS)) + 1
  const rang = Math.round((lundi(aujourdhui) - premier) / (7 * JOUR_MS)) + 1
  return { rang, total }
}

/** « 11 h », « 1 h 30 », « 45 min ». */
export function duree(minutes) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (!h) return `${m} min`
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

/**
 * La charge par semaine, dite en clair ; `[]` sans charge (aucune semaine planifiée). Médianes et fourchette sont
 * celles du serveur (`ChargeDeLaClasse`) ; `estimee` se dit, jamais ne se tait.
 */
export function chargeEnClair(charge) {
  if (!charge) return []
  const lignes = [{ valeur: duree(charge.seances_minutes), texte: 'de séances par semaine' }]
  if (charge.facultatives_minutes > 0) lignes.push({ valeur: `+ ${duree(charge.facultatives_minutes)}`, texte: 'de séances facultatives' })
  const { min, max } = charge.evaluations
  lignes.push({
    valeur: min === max ? String(min) : `${min} à ${max}`,
    texte: `${max > 1 ? 'évaluations' : 'évaluation'} par semaine`,
  })
  return lignes
}

/** « KY » pour « Koffi Yao » : aucune photo n'existe côté serveur, la fiche affiche les initiales. */
export function initiales(nom) {
  const mots = String(nom ?? '').trim().split(/\s+/).filter(Boolean)
  if (!mots.length) return '?'
  return (mots.length === 1 ? mots[0].slice(0, 2) : `${mots[0][0]}${mots.at(-1)[0]}`).toUpperCase()
}

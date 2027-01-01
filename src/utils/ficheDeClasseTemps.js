import { FUSEAUX } from '@/constants/rappelsDeLEcole'

/**
 * #913 (F3) : les heures de la fiche de classe. Le serveur rend des instants ISO en UTC et le `fuseau` de l'école
 * (zone IANA, lms_backend#1975) ; tout est mis en forme ICI, dans ce fuseau, jamais dans celui du navigateur : un
 * apprenant en voyage lit l'heure de son école, et chaque élément reste dans la semaine où le serveur l'a rangé.
 */

const FUSEAU_PAR_DEFAUT = 'Africa/Abidjan'
const formats = new Map()

function format(fuseau, options) {
  const cle = `${fuseau}|${JSON.stringify(options)}`
  if (!formats.has(cle)) formats.set(cle, new Intl.DateTimeFormat('fr-FR', { timeZone: fuseau, ...options }))
  return formats.get(cle)
}

/** Une zone que le navigateur connaît ; sinon celle de l'école par défaut (GMT), jamais une exception à l'écran. */
export function fuseauSur(fuseau) {
  if (typeof fuseau !== 'string' || fuseau === '') return FUSEAU_PAR_DEFAUT
  try {
    format(fuseau, { hour: '2-digit' })
    return fuseau
  } catch {
    return FUSEAU_PAR_DEFAUT
  }
}

/** Les parties d'un instant dans le fuseau, en nombres. */
function parties(instant, fuseau) {
  const date = instant instanceof Date ? instant : new Date(instant)
  const lues = format(fuseauSur(fuseau), {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)
  const p = Object.fromEntries(lues.filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]))
  return { annee: p.year, mois: p.month, jour: p.day, heure: p.hour % 24, minute: p.minute }
}

const deux = (n) => String(n).padStart(2, '0')

/** « 09:05 », l'heure de l'instant dans le fuseau de l'école. */
export function heureDansLeFuseau(instant, fuseau) {
  const p = parties(instant, fuseau)
  return `${deux(p.heure)}:${deux(p.minute)}`
}

/** « 2027-01-19 », le jour du calendrier de l'école où tombe l'instant. */
export function jourDansLeFuseau(instant, fuseau) {
  const p = parties(instant, fuseau)
  return `${p.annee}-${deux(p.mois)}-${deux(p.jour)}`
}

/** Le décalage du fuseau à cet instant : « GMT », « GMT+1 », « GMT-3:30 ». Calculé, jamais lu dans une table. */
export function decalageDuFuseau(fuseau, instant = new Date()) {
  const date = instant instanceof Date ? instant : new Date(instant)
  const p = parties(date, fuseau)
  const minutes = Math.round((Date.UTC(p.annee, p.mois - 1, p.jour, p.heure, p.minute) - Math.floor(date.getTime() / 60000) * 60000) / 60000)
  if (minutes === 0) return 'GMT'
  const signe = minutes > 0 ? '+' : '-'
  const h = Math.floor(Math.abs(minutes) / 60)
  const m = Math.abs(minutes) % 60
  return `GMT${signe}${h}${m ? `:${deux(m)}` : ''}`
}

/** « heure d’Abidjan (GMT) » pour un fuseau proposé par l'école ; sinon la zone et son décalage. */
export function heureDeLEcole(fuseau, instant = new Date()) {
  const connu = FUSEAUX.find((f) => f.zone === fuseau)
  if (connu) return connu.heure
  const sur = fuseauSur(fuseau)
  return `heure de ${sur.split('/').pop().replace(/_/g, ' ')} (${decalageDuFuseau(sur, instant)})`
}

/** Une date du calendrier (« 2027-01-19 ») lue à midi UTC : aucun fuseau ne la fait changer de jour. */
const midi = (jour) => new Date(`${jour}T12:00:00Z`)

/** « mar. 19 janv. » pour une date du calendrier de l'école. */
export function jourCourt(jour) {
  return format('UTC', { weekday: 'short', day: 'numeric', month: 'short' }).format(midi(jour))
}

/** La case de date d'une ligne : « MAR » et « 19 », dans le fuseau de l'école. */
export function caseDeDate(instant, fuseau) {
  const jour = jourDansLeFuseau(instant, fuseau)
  const semaine = format('UTC', { weekday: 'short' }).format(midi(jour)).replace('.', '')
  return { jour, semaine, quantieme: Number(jour.slice(8, 10)) }
}

/** « du lun. 4 janv. au dim. 10 janv. » pour deux dates du calendrier. */
export function plageDeJours(du, au) {
  return `du ${jourCourt(du)} au ${jourCourt(au)}`
}

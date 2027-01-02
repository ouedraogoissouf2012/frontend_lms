// #947 — les constats du parcours « la carte de séance du coordinateur dit son responsable »
// (e2e/parcours-carte-coordinateur.mjs), purs pour être testés (tests/unit/carteCoordinateur947.test.js). Le parcours
// lit l'écran « Séances & Visio » du coordinateur (/coordinateur/seances) ; ce module dit ce qui est attendu, et pourquoi.
//
// Les outils E2E sont copiés seuls (`cp mesure/e2e/*.mjs outils/`) : la mention complète et la marque de l'option du
// choix viennent des modules de #871-d et #871, copiés avec celui-ci, pour que les trois écrans se jugent à l'identique.
import { mentionComplete } from './invitation-en-attente.mjs'

/** Le nom lu est EXACTEMENT celui attendu (espaces réduits) ; rien de lu est rouge. */
export function nomLu(lu, attendu) {
  return typeof lu === 'string' && typeof attendu === 'string' && attendu !== '' && lu.replace(/\s+/g, ' ').trim() === attendu
}

/** Aucune mention : un NOMBRE lu, égal à 0. Rien de lu (carte introuvable) est rouge : rien n'est supposé. */
const aucune = (lu) => lu === 0

/** Un envoi « Modifier » accepté, qui porte le responsable choisi et que le serveur rend tel quel. */
export function envoiAccepte(lu, id) {
  return Number.isInteger(id) && lu?.statut === 200 && lu?.envoye === id && lu?.rendu === id
}

/**
 * Chaque constat : où il se lit (`ou`), ce qui est attendu (dit en clair) et son juge (pur), qui reçoit la lecture et le
 * contexte de la préparation (e2e/carte-coordinateur.php). Les lectures absentes sont ROUGES.
 */
export const CONSTATS = Object.freeze([
  {
    ou: 'attenteNom',
    libelle: 'La carte du TP dit son responsable, dont le compte attend son activation',
    attendu: 'le nom de l’enseignant en attente',
    juger: (lu, c) => nomLu(lu, c?.attente?.enseignant?.nom),
  },
  {
    ou: 'attenteMention',
    libelle: 'La carte du TP dit l’invitation en attente de son responsable',
    attendu: '« Invitation en attente d’activation », l’explication et le lien vers Utilisateurs',
    juger: mentionComplete,
  },
  {
    ou: 'controleNom',
    libelle: 'La carte du contrôle dit son responsable activé',
    attendu: 'le nom du formateur',
    juger: (lu, c) => nomLu(lu, c?.controle?.enseignant?.nom),
  },
  {
    ou: 'controleMention',
    libelle: 'La carte d’un responsable activé ne dit aucune invitation',
    attendu: 'aucune mention',
    juger: aucune,
  },
  {
    ou: 'choixEnvoi',
    libelle: 'Modifier le contrôle (#964) : l’enseignant en attente choisi, envoyé et rendu',
    attendu: 'PUT 200, `responsable_id` de l’enseignant en attente',
    juger: (lu, c) => envoiAccepte(lu, c?.attente?.enseignant?.id),
  },
  {
    ou: 'choixNom',
    libelle: 'Après le choix, la carte du contrôle dit le nouveau responsable',
    attendu: 'le nom de l’enseignant en attente',
    juger: (lu, c) => nomLu(lu, c?.attente?.enseignant?.nom),
  },
  {
    ou: 'choixMention',
    libelle: 'Après le choix, la carte du contrôle dit son invitation en attente',
    attendu: '« Invitation en attente d’activation », l’explication et le lien vers Utilisateurs',
    juger: mentionComplete,
  },
  {
    ou: 'retourEnvoi',
    libelle: 'Modifier le contrôle : le formateur rendu, envoyé et rendu',
    attendu: 'PUT 200, `responsable_id` du formateur',
    juger: (lu, c) => envoiAccepte(lu, c?.controle?.enseignant?.id),
  },
  {
    ou: 'retourNom',
    libelle: 'Après le retour, la carte du contrôle dit le formateur',
    attendu: 'le nom du formateur',
    juger: (lu, c) => nomLu(lu, c?.controle?.enseignant?.nom),
  },
  {
    ou: 'retourMention',
    libelle: 'Après le retour, la carte du contrôle ne dit plus d’invitation',
    attendu: 'aucune mention',
    juger: aucune,
  },
])

const dire = (lu) => {
  if (lu === undefined || lu === null || lu === '') return 'rien de lu'
  return typeof lu === 'string' ? lu : JSON.stringify(lu)
}

/** @returns {{ libelle: string, attendu: string, vert: boolean, lu?: string }[]} */
export function constater(lectures, contexte) {
  return CONSTATS.map(({ ou, libelle, attendu, juger }) => {
    const vert = juger(lectures?.[ou], contexte) === true
    return vert ? { libelle, attendu, vert } : { libelle, attendu, vert, lu: dire(lectures?.[ou]) }
  })
}

/**
 * @param {{ compte: string, taille: string, echec: string|null, constats: object[] }[]} resultats
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumeCarteCoordinateur(resultats) {
  const lignes = ['### La carte de séance du coordinateur dit son responsable (#947)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.compte}, ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    if (!r.constats?.length) vert = false
    for (const c of r.constats ?? []) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} (${c.attendu})${c.lu ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/carte-coordinateur/<étape>_<taille>_{clair,sombre}.png` (étapes `cartes`, `choix`,'
    + ' `retour`) et la carte seule (`<étape>-carte_*`). Verdict : ' + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

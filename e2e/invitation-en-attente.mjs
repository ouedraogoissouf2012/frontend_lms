// #871-d (recette du 22/12, VIS04, p. 24 « Invitation en attente ») — les constats du parcours « l'invitation en attente
// du responsable » (e2e/parcours-invitation-en-attente.mjs), purs pour être testés
// (tests/unit/e2eInvitationEnAttente871d.test.js). Le parcours lit l'écran ; ce module dit ce qui est attendu, et pourquoi.
//
// Les outils E2E sont copiés seuls (`cp mesure/e2e/*.mjs outils/`) : ils ne lisent pas `src/`. Les textes attendus sont
// donc redits ici, à l'identique de src/utils/invitationDuResponsable.js (le test unitaire les confronte).

/** L'étiquette, la même que la carte d'un enseignant (EnseignantCard.vue). */
export const LIBELLE = 'Invitation en attente d’activation'
/** Ce que l'explication doit dire pour finaliser l'accès : le lien d'activation, et où le renvoyer. */
export const EXPLICATION = ['lien d’activation', 'Utilisateurs']
/** Où mène le lien de la mention : l'annuaire, qui renvoie le lien d'activation (#788). */
export const LIEN = '/admin/users'

/**
 * Une mention complète : l'étiquette, l'explication, et le lien vers l'annuaire.
 * @param {{ texte?: string|null, lien?: string|null }|null|undefined} lu
 */
export function mentionComplete(lu) {
  if (typeof lu?.texte !== 'string' || typeof lu?.lien !== 'string') return false
  return lu.texte.includes(LIBELLE) && EXPLICATION.every((f) => lu.texte.includes(f)) && new URL(lu.lien, 'http://x').pathname === LIEN
}

/** Aucune mention : un NOMBRE lu, égal à 0. Rien de lu (carte introuvable) est rouge : rien n'est supposé. */
const aucune = (lu) => lu === 0

/**
 * La confirmation « Programmer en visio » du TP dont le responsable est en attente : l'état à côté de son nom, et qui
 * pourra démarrer tant que son compte n'est pas activé.
 * @param {string} lu le texte de la fenêtre
 * @param {{ enseignant?: string }} contexte
 */
export function confirmationDitLAttente(lu, contexte) {
  if (typeof lu !== 'string' || !contexte?.enseignant) return false
  return [`${contexte.enseignant} · ${LIBELLE}`, `Un coordinateur de l’école ; ${contexte.enseignant} dès l’activation de son compte`]
    .every((attendu) => lu.includes(attendu))
}

/**
 * Chaque constat : où il se lit (`ou`), ce qui est attendu (dit en clair) et son juge (pur), qui reçoit la lecture et le
 * contexte de la préparation (e2e/invitation-en-attente.php). Les lectures absentes sont ROUGES.
 */
export const CONSTATS = Object.freeze([
  {
    ou: 'listeMention',
    libelle: 'Séances : la carte du TP dit l’invitation en attente de son responsable',
    attendu: `« ${LIBELLE} », l’explication et le lien vers Utilisateurs`,
    juger: mentionComplete,
  },
  {
    ou: 'listeControle',
    libelle: 'Séances : la carte d’un responsable activé ne dit rien',
    attendu: 'aucune mention',
    juger: aucune,
  },
  {
    ou: 'confirmation',
    libelle: 'Programmer en visio : le responsable en attente, et qui pourra démarrer',
    attendu: `« Nom · ${LIBELLE} » et « Un coordinateur de l’école ; Nom dès l’activation de son compte »`,
    juger: confirmationDitLAttente,
  },
  {
    ou: 'annulee',
    libelle: 'Programmer en visio : annulée, rien ne part',
    attendu: 'aucune requête toggle-visio',
    juger: (lu) => lu === 0,
  },
  {
    ou: 'ficheMention',
    libelle: 'Fiche de classe : la carte du TP dit l’invitation en attente',
    attendu: `« ${LIBELLE} », l’explication et le lien vers Utilisateurs`,
    juger: mentionComplete,
  },
  {
    ou: 'ficheControle',
    libelle: 'Fiche de classe : la carte d’un responsable activé ne dit rien',
    attendu: 'aucune mention',
    juger: aucune,
  },
  {
    ou: 'detailMention',
    libelle: 'Fiche de la séance : l’en-tête dit l’invitation en attente',
    attendu: `« ${LIBELLE} », l’explication et le lien vers Utilisateurs`,
    juger: mentionComplete,
  },
  {
    ou: 'detailControle',
    libelle: 'Fiche de la séance d’un responsable activé : rien',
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
export function resumeInvitationEnAttente(resultats) {
  const lignes = ['### L’invitation en attente du responsable de séance (#871-d)', '']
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
  lignes.push('Captures : `captures/invitation-en-attente/<compte>_{liste,confirmation,fiche,detail}_{grand,telephone}_{clair,sombre}.png`'
    + ' et la mention seule (`*_mention_*`). Verdict : ' + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

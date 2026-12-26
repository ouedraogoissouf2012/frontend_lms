// #871-b — les constats du parcours « la fiche de classe, le formulaire et la programmation en visio disent la séance »
// (e2e/parcours-fiche-et-visio.mjs), purs pour être testés (tests/unit/e2eFicheEtVisio871b.test.js). Le parcours lit
// l'écran ; ce module dit ce qui est attendu, et pourquoi.

/** Ce que l'écran ne doit plus dire : l'opération laissée à l'utilisateur (SEA07). */
export const OPERATION_BRUTE = /début \+ 2 h/

/**
 * Chaque constat : où il se lit (`ou`), ce qui est attendu (dit en clair) et son juge (pur), qui reçoit la lecture
 * et le contexte de la préparation (e2e/fiche-et-visio.php). Les lectures absentes sont ROUGES : rien n'est supposé.
 */
export const CONSTATS = Object.freeze([
  {
    ou: 'ongletNom',
    libelle: 'Fiche de classe : l’onglet compte la grille hebdomadaire, et le dit (SEA04)',
    attendu: 'un onglet « Grille hebdomadaire », aucun « Planning »',
    juger: (lu) => Array.isArray(lu) && lu.some((t) => t.startsWith('Grille hebdomadaire')) && !lu.some((t) => t.startsWith('Planning')),
  },
  {
    ou: 'ongletVide',
    libelle: 'Fiche de classe : sans grille, « Aucune grille hebdomadaire créée » (SEA04)',
    attendu: 'le texte, et le renvoi aux séances programmées',
    juger: (lu) => typeof lu === 'string' && lu.includes('Aucune grille hebdomadaire créée.') && lu.includes('Séances à venir'),
  },
  {
    ou: 'carteTitre',
    libelle: 'Fiche de classe : la carte de la séance porte son titre',
    attendu: 'le titre du TP en tête de sa carte',
    juger: (lu, contexte) => typeof lu === 'string' && lu === contexte?.titre,
  },
  {
    ou: 'responsable',
    libelle: 'Nouvelle séance : « Enseignant responsable », proposé à partir de la classe et de la matière (SEA01)',
    attendu: 'le formateur désigné au couple classe + matière',
    juger: (lu, contexte) => typeof lu === 'string' && lu.includes('Enseignant responsable') && Boolean(contexte?.enseignant) && lu.includes(contexte.enseignant),
  },
  {
    ou: 'finPrevue',
    libelle: 'Nouvelle séance : « Fin prévue à 12 h (durée 2 h) », jamais « début + 2 h » (SEA07)',
    attendu: 'la fin dite à l’heure, avec sa durée',
    juger: (lu) => typeof lu === 'string' && lu.startsWith('Fin prévue à 12 h (durée 2 h)') && !OPERATION_BRUTE.test(lu),
  },
  {
    ou: 'confirmation',
    libelle: 'Programmer en visio : la confirmation montre la séance (VIS02/VIS04)',
    attendu: 'titre, classe, créneau, responsable, et qui pourra démarrer',
    juger: confirmationComplete,
  },
  {
    ou: 'annulee',
    libelle: 'Programmer en visio : annulée, rien ne part',
    attendu: 'aucune requête toggle-visio',
    juger: (lu) => lu === 0,
  },
])

/**
 * La confirmation dit le titre, la classe, le créneau, le responsable et qui pourra démarrer.
 * @param {string} lu le texte de la fenêtre
 * @param {{ titre?: string, classe?: string, enseignant?: string }} contexte
 */
export function confirmationComplete(lu, contexte) {
  if (typeof lu !== 'string' || !contexte?.titre || !contexte?.classe || !contexte?.enseignant) return false
  return [contexte.titre, contexte.classe, 'Créneau', 'Enseignant responsable', `${contexte.enseignant}, ou un coordinateur de l’école`]
    .every((attendu) => lu.includes(attendu))
}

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

/** @returns {{ markdown: string, vert: boolean }} */
export function resumeFicheEtVisio(resultats) {
  const lignes = ['### La fiche de classe, le formulaire et la programmation en visio disent la séance (#871-b)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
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
  lignes.push('Captures : `captures/fiche-et-visio/{fiche,fiche-onglet,fiche-carte,formulaire,confirmation}_{grand,telephone}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

// #871 — les constats du parcours « les séances à venir se retrouvent » (e2e/parcours-seances-a-venir.mjs), purs pour
// être testés (tests/unit/e2eSeancesAVenir871.test.js). Le parcours lit l'écran et la réponse du serveur ; ce module dit
// ce qui est attendu, et pourquoi.

/** Le serveur lit d'AUJOURD'HUI à aujourd'hui + N jours (LocalSeancesListReader, SeancesListQueryService). */
export const AUCUN_PASSE = /derni(er|ère)s?/i

/**
 * Chaque constat : où il se lit (`ou`), ce qui est attendu (dit en clair) et son juge (pur).
 * Les lectures absentes sont ROUGES : rien n'est supposé.
 */
export const CONSTATS = Object.freeze([
  {
    ou: 'seancesCarte',
    libelle: 'Séances : le TP de demain paraît, la période de formation « en cours » choisie (SEA02)',
    attendu: 'la carte du TP',
    juger: (lu) => lu === 'visible',
  },
  {
    ou: 'seancesChoix',
    libelle: 'Séances : le filtre des dates s’ouvre sur « À venir » (SEA03)',
    attendu: 'un choix « À venir » sélectionné',
    juger: (lu) => typeof lu === 'string' && lu.startsWith('À venir'),
  },
  {
    ou: 'seancesOptions',
    libelle: 'Séances : « Aujourd’hui » et « N prochains jours », jamais « derniers » (SEA03)',
    attendu: 'Aujourd’hui, des prochains jours, aucun « derniers »',
    juger: optionsJustes,
  },
  {
    ou: 'seancesBornes',
    libelle: 'Séances : les bornes affichées sont celles que le serveur a lues (meta) (SEA03)',
    attendu: 'les deux dates de `meta` affichées',
    juger: bornesAffichees,
  },
  {
    ou: 'seancesNoms',
    libelle: 'Séances : « Dates des séances » et « Période de formation » (SEA05)',
    attendu: 'les deux noms',
    juger: (lu) => Array.isArray(lu) && lu.includes('Dates des séances') && lu.includes('Période de formation'),
  },
  {
    ou: 'creeeMasquee',
    libelle: 'Séances : la séance créée, masquée par un filtre, s’ouvre par un lien (SEA03)',
    attendu: 'un lien « Ouvrir la séance » vers sa fiche',
    juger: (lu, contexte) => lu === `/seances/${contexte?.creee}`,
  },
  {
    ou: 'visioCarte',
    libelle: 'Visioconférences : la visio de demain paraît (VIS01)',
    attendu: 'la carte de la visio',
    juger: (lu) => lu === 'visible',
  },
  {
    ou: 'visioOptions',
    libelle: 'Visioconférences : « Aujourd’hui » et « N prochains jours », jamais « derniers » (VIS01)',
    attendu: 'Aujourd’hui, des prochains jours, aucun « derniers »',
    juger: optionsJustes,
  },
  {
    ou: 'visioBornes',
    libelle: 'Visioconférences : les bornes affichées sont celles que le serveur a lues (meta) (VIS01)',
    attendu: 'les deux dates de `meta` affichées',
    juger: bornesAffichees,
  },
  {
    ou: 'visioVide',
    libelle: 'Visioconférences : la liste vide propose « Voir les séances à programmer en visio » (VIS01)',
    attendu: 'un lien vers /admin/seances',
    juger: (lu) => lu === '/admin/seances',
  },
  {
    ou: 'detailsSouris',
    libelle: 'Visioconférences : « Détails » ouvre la fiche de la séance, à la souris',
    attendu: 'la fiche /seances/{id}',
    juger: (lu, contexte) => lu === `/seances/${contexte?.visio}`,
  },
  {
    ou: 'detailsClavier',
    libelle: 'Visioconférences : « Détails » ouvre la fiche de la séance, au clavier (Entrée)',
    attendu: 'la fiche /seances/{id}',
    juger: (lu, contexte) => lu === `/seances/${contexte?.visio}`,
  },
])

/** Les choix du filtre des dates : « Aujourd'hui », au moins un « N prochains jours », aucun « derniers ». */
export function optionsJustes(options) {
  if (!Array.isArray(options) || options.length === 0) return false
  return options.some((o) => /^Aujourd['’]hui$/.test(o))
    && options.some((o) => /prochains jours/.test(o))
    && !options.some((o) => AUCUN_PASSE.test(o))
}

/**
 * Les bornes lues par le serveur (`meta.date_debut`, `meta.date_fin`, formatées par le navigateur en fr-FR) se lisent
 * dans le texte de la barre de filtres.
 * @param {{ attendus?: string[], texte?: string }} lu
 */
export function bornesAffichees(lu) {
  const attendus = lu?.attendus ?? []
  return attendus.length === 2 && attendus.every((d) => typeof d === 'string' && d && String(lu.texte ?? '').includes(d))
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
export function resumeSeancesAVenir(resultats) {
  const lignes = ['### Les séances et les visios à venir se retrouvent (#871)', '']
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
  lignes.push('Captures : `captures/seances-a-venir/{seances,creee,visio,vide}_{grand,telephone}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

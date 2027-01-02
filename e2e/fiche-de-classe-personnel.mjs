// #913 (F5a, lms_backend#1983) — les constats du parcours « l'onglet Programme de la fiche de classe, vue du
// personnel » (e2e/parcours-fiche-de-classe-personnel.mjs), purs pour être testés
// (tests/unit/e2eFicheDeClassePersonnel913.test.js). Le parcours lit l'écran et la réponse du serveur (le CORPS de
// GET /lms/classes/{id}/programme, clé `chiffres`) ; ce module dit ce qui est attendu. Rien de lu n'est jamais vert.
//
// Qui : `lms-formateur` (l'enseignant de la classe, école créée depuis le LMS), `lms-gestion` (l'admin de cette
// école), `klassci-formateur` (l'enseignant de l'école KLASSCI, où le LMS ne lit aucune présence).

const contient = (liste, v) => Array.isArray(liste) && liste.includes(v)
const commencePar = (liste, debut) => Array.isArray(liste) && liste.some((t) => typeof t === 'string' && t.startsWith(debut))
const ligne = (lu, cle) => lu?.lignes?.[cle] ?? null
const serveur = (lu, cle) => lu?.serveur?.[cle]
const sansDefilement = (lu) => Number.isFinite(lu?.largeur?.document) && lu.largeur.document <= lu.largeur.fenetre && lu?.debordePage === false

const LMS = ['lms-formateur', 'lms-gestion']
const TOUS = [...LMS, 'klassci-formateur']
const DEUX_TAILLES = ['grand', 'telephone']

/** Les textes attendus des chiffres du jeu (e2e/fiche-de-classe-personnel.php) : 4 apprenants inscrits. */
export const ATTENDUS = Object.freeze({
  presence: '1 présent sur 4',
  ouverture: 'Enregistrement ouvert par 2 apprenants, dont 1 absent sur 3',
  rappels: 'Rappels envoyés à 2 apprenants',
  coupes: '1 apprenant a coupé ses rappels',
  copies: ['2 copies rendues sur 4', '1 à corriger', 'Moyenne 14/20'],
  reserve: 'Chiffres réservés à son enseignant',
})

/** Les absents de la séance de l'enseignant, lus dépliés : Bakary l'a ouvert, Chantal non, Drissa excusé. */
function absentsJustes(absents) {
  if (!Array.isArray(absents) || absents.length !== 3) return false
  const de = (nom) => absents.find((a) => typeof a === 'string' && a.startsWith(nom)) ?? ''
  return de('Bakary Absent E2E').includes('ouvert le ') && de('Chantal Absente E2E').includes('pas encore ouvert')
    && de('Drissa Excusé E2E').includes('absence justifiée')
}

/**
 * Chaque constat : `ou` (sa clé), pour qui et à quelles tailles, ce qui est attendu (en clair) et son juge (pur, sur la
 * lecture entière d'une taille).
 */
export const CONSTATS = Object.freeze([
  {
    ou: 'onglet', qui: TOUS, tailles: DEUX_TAILLES,
    libelle: 'La fiche de classe offre l’onglet « Programme » au personnel',
    attendu: 'le bouton d’onglet « Programme », puis GET /lms/classes/{id}/programme à son ouverture',
    juger: (lu) => lu?.onglet === true && lu?.reponse?.statut === 200,
    montrer: (lu) => ({ onglet: lu?.onglet, reponse: lu?.reponse }),
  },
  {
    ou: 'reponse', qui: TOUS, tailles: DEUX_TAILLES,
    libelle: 'Le serveur dit à quel titre le compte lit la fiche',
    attendu: '`lecteur` : formateur pour l’enseignant, gestion pour l’admin',
    juger: (lu) => typeof lu?.attendu?.lecteur === 'string' && lu?.reponse?.lecteur === lu.attendu.lecteur,
  },
  {
    ou: 'serveur', qui: LMS, tailles: ['grand'],
    libelle: 'Les chiffres du serveur sont ceux du jeu',
    attendu: 'sa séance : 1 présent, 3 absents, ouverte par 2 ; son évaluation : 2 rendues, 1 à corriger, 14/20 ; la séance du collègue : sans chiffres pour l’enseignant, avec pour la gestion',
    juger: (lu) => {
      const s = serveur(lu, 'sienne'); const e = serveur(lu, 'evSienne'); const c = serveur(lu, 'collegue')
      return s?.presents === 1 && s?.absents?.length === 3 && s?.ouvert_par === 2
        && e?.rendus === 2 && e?.a_corriger === 1 && e?.moyenne_sur_20 === 14
        && (lu?.attendu?.lecteur === 'formateur' ? c === null : c !== null && c !== undefined)
    },
    montrer: (lu) => lu?.serveur,
  },
  {
    ou: 'portee', qui: ['lms-formateur'], tailles: DEUX_TAILLES,
    libelle: '« Mes séances » par défaut : les lignes du collègue n’y sont pas',
    attendu: 'les boutons « Mes séances » (pressé) et « Toute la classe » ; sa séance affichée, pas celle du collègue',
    juger: (lu) => JSON.stringify(lu?.portee?.boutons) === JSON.stringify(['Mes séances', 'Toute la classe'])
      && lu?.portee?.presse === 'Mes séances' && ligne(lu, 'sienne') !== null && ligne(lu, 'collegue') === null
      && ligne(lu, 'evCollegue') === null,
    montrer: (lu) => ({ portee: lu?.portee, sienne: ligne(lu, 'sienne') !== null, collegue: ligne(lu, 'collegue') !== null }),
  },
  {
    ou: 'presence', qui: LMS, tailles: DEUX_TAILLES,
    libelle: 'La présence de la séance terminée, en nombres et sans pourcentage',
    attendu: `« ${ATTENDUS.presence} » ; aucun « % » dans le programme`,
    juger: (lu) => contient(ligne(lu, 'sienne')?.chiffres, ATTENDUS.presence) && lu?.pourcent === false,
    montrer: (lu) => ({ chiffres: ligne(lu, 'sienne')?.chiffres, pourcent: lu?.pourcent }),
  },
  {
    ou: 'ouverture', qui: LMS, tailles: DEUX_TAILLES,
    libelle: '« Ouvert par » sur la séance dont l’enregistrement est disponible',
    attendu: `« ${ATTENDUS.ouverture} »`,
    juger: (lu) => contient(ligne(lu, 'sienne')?.chiffres, ATTENDUS.ouverture),
    montrer: (lu) => ligne(lu, 'sienne')?.chiffres,
  },
  {
    ou: 'absents', qui: LMS, tailles: DEUX_TAILLES,
    libelle: 'La liste des absents se déplie : qui a ouvert l’enregistrement',
    attendu: 'Bakary « ouvert le … », Chantal « pas encore ouvert », Drissa « absence justifiée »',
    juger: (lu) => absentsJustes(lu?.absents),
  },
  {
    ou: 'rappels', qui: LMS, tailles: DEUX_TAILLES,
    libelle: 'Les rappels de la séance à venir',
    attendu: `« ${ATTENDUS.rappels} : … » et « ${ATTENDUS.coupes} »`,
    juger: (lu) => commencePar(ligne(lu, 'aVenir')?.chiffres, `${ATTENDUS.rappels} : `)
      && (ligne(lu, 'aVenir')?.chiffres ?? []).some((t) => t.includes(ATTENDUS.coupes)),
    montrer: (lu) => ligne(lu, 'aVenir')?.chiffres,
  },
  {
    ou: 'copies', qui: LMS, tailles: DEUX_TAILLES,
    libelle: 'Les copies de l’évaluation de l’enseignant',
    attendu: ATTENDUS.copies.map((t) => `« ${t} »`).join(', '),
    juger: (lu) => ATTENDUS.copies.every((t) => contient(ligne(lu, 'evSienne')?.chiffres, t)),
    montrer: (lu) => ligne(lu, 'evSienne')?.chiffres,
  },
  {
    ou: 'gestes', qui: ['lms-formateur'], tailles: DEUX_TAILLES,
    libelle: 'Les gestes de l’enseignant : corriger ses copies, ouvrir sa fiche de séance',
    attendu: '« Corriger (1) » vers /teacher/evaluations/{id}/corrections ; « Fiche de séance » vers /seances/{id} ; aucun lien d’apprenant',
    juger: (lu) => ligne(lu, 'evSienne')?.geste?.texte === 'Corriger (1)'
      && ligne(lu, 'evSienne')?.geste?.href === `/teacher/evaluations/${lu?.attendu?.evSienne}/corrections`
      && ligne(lu, 'sienne')?.geste?.texte === 'Fiche de séance' && ligne(lu, 'sienne')?.geste?.href === `/seances/${lu?.attendu?.sienne}`
      && Array.isArray(lu?.liens) && !lu.liens.some((h) => h.startsWith('/student/')),
    montrer: (lu) => ({ evaluation: ligne(lu, 'evSienne')?.geste, seance: ligne(lu, 'sienne')?.geste, liens: lu?.liens }),
  },
  {
    ou: 'classe', qui: ['lms-formateur'], tailles: DEUX_TAILLES,
    libelle: '« Toute la classe » : les lignes du collègue, sans leurs chiffres',
    attendu: `la séance et l’évaluation du collègue, chacune « ${ATTENDUS.reserve} », sans chiffre`,
    juger: (lu) => ['collegue', 'evCollegue'].every((cle) => {
      const l = lu?.classe?.[cle]
      return l?.reserve === true && Array.isArray(l?.chiffres) && l.chiffres.length === 0
    }) && lu?.classe?.presse === 'Toute la classe',
    montrer: (lu) => lu?.classe,
  },
  {
    ou: 'gestion', qui: ['lms-gestion'], tailles: DEUX_TAILLES,
    libelle: 'La gestion voit toute la classe, chiffres compris, sans choix de portée',
    attendu: `aucun bouton « Mes séances » ; la séance du collègue avec « ${ATTENDUS.presence} » ; rien de réservé ; aucun « Corriger »`,
    juger: (lu) => Array.isArray(lu?.portee?.boutons) && lu.portee.boutons.length === 0
      && contient(ligne(lu, 'collegue')?.chiffres, ATTENDUS.presence) && ligne(lu, 'collegue')?.reserve === false
      && ligne(lu, 'sienne')?.geste?.texte === 'Fiche de séance' && (ligne(lu, 'evSienne')?.geste ?? null) === null,
    montrer: (lu) => ({ portee: lu?.portee, collegue: ligne(lu, 'collegue'), evSienne: ligne(lu, 'evSienne') }),
  },
  {
    ou: 'klassci', qui: ['klassci-formateur'], tailles: DEUX_TAILLES,
    libelle: 'École KLASSCI : ses chiffres, sans aucune présence ni « 0 % »',
    attendu: 'sa séance passée : `chiffres` rendu, `presents` et `absents` à null ; à l’écran, ni « présent » ni « % »',
    juger: (lu) => {
      const c = serveur(lu, 'passee')
      const l = ligne(lu, 'passee')
      return c !== null && c !== undefined && c.presents === null && c.absents === null && l !== null
        && !(l.chiffres ?? []).some((t) => /présent/.test(t)) && lu?.pourcent === false
    },
    montrer: (lu) => ({ serveur: serveur(lu, 'passee'), ligne: ligne(lu, 'passee'), pourcent: lu?.pourcent }),
  },
  {
    ou: 'largeur', qui: TOUS, tailles: ['telephone'],
    libelle: 'À 390 px, aucun défilement de côté',
    attendu: 'largeur du document ≤ largeur de la fenêtre ; ni le document ni `.content-area` ne débordent',
    juger: sansDefilement,
    montrer: (lu) => ({ largeur: lu?.largeur, debordePage: lu?.debordePage }),
  },
])

const vide = (v) => v === undefined || v === null || v === ''
  || (typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(vide))

const dire = (lu) => {
  if (vide(lu)) return 'rien de lu'
  return typeof lu === 'string' ? lu : JSON.stringify(lu).slice(0, 500)
}

/** Les constats d'un compte à une taille ; `lu` est la lecture entière de cette taille. */
export function constater(qui, taille, lu) {
  return CONSTATS.filter((c) => c.qui.includes(qui) && c.tailles.includes(taille)).map(({ ou, libelle, attendu, juger, montrer }) => {
    const vert = juger(lu) === true
    return vert ? { libelle, attendu, vert } : { libelle, attendu, vert, lu: dire(montrer ? montrer(lu) : lu?.[ou]) }
  })
}

/** @returns {{ markdown: string, vert: boolean }} */
export function resumeFicheDuPersonnel(resultats) {
  const lignes = ['### L’onglet Programme de la fiche de classe, vue du personnel, 1920 et 390 (#913 F5a)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.qui}`)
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
  lignes.push('Captures : `captures/fiche-personnel/{lms-formateur,lms-gestion,klassci-formateur}_{grand,telephone}_{clair,sombre}.png`, '
    + '`lms-formateur-classe_{grand,telephone}_{clair,sombre}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

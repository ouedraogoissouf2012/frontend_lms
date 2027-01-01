// #913 (F3, lms_backend#1975) — les constats du parcours « la fiche de classe de l'apprenant »
// (e2e/parcours-fiche-de-classe.mjs), purs pour être testés (tests/unit/e2eFicheDeClasse913.test.js). Le parcours lit
// l'écran et la réponse du serveur (le CORPS de GET /lms/classes/{id}/programme) ; ce module dit ce qui est attendu.
// Rien de lu n'est jamais vert.

/** Les puces d'assiduité : aucune ne s'affiche sur une séance d'une école KLASSCI (le LMS n'y lit aucune présence). */
export const PUCES_D_ASSIDUITE = Object.freeze(['Suivie', 'Manquée', 'Non suivie', 'Absence justifiée'])

const chaine = (v) => typeof v === 'string' && v !== ''
const contient = (liste, v) => Array.isArray(liste) && liste.includes(v)

/** L'heure « HH:MM – HH:MM » d'une séance dans un fuseau (Intl de Node : indépendant du fuseau de la machine). */
export function heureAttendue(debut, fin, fuseau) {
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: fuseau, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return `${f.format(new Date(debut))} – ${f.format(new Date(fin))}`
}

/** La ligne d'un élément seedé, lue à l'écran : ses puces, son geste, son heure, son badge. */
const ligne = (lu, cle) => lu?.lignes?.[cle] ?? null
/** L'élément seedé, tel que le serveur le rend. */
const serveur = (lu, cle) => lu?.serveur?.[cle] ?? null

/**
 * Chaque constat : `ou` (sa clé), pour quel volet et quelles tailles, ce qui est attendu (en clair) et son juge (pur,
 * sur la lecture entière d'une taille). Volets : `lms` (école créée depuis le LMS) et `klassci`.
 */
export const CONSTATS = Object.freeze([
  {
    ou: 'lien', volets: ['lms', 'klassci'], tailles: ['grand', 'telephone'],
    libelle: 'Mes Cours : « Mes classes » mène à la fiche de la classe',
    attendu: 'le lien au nom de la classe, puis l’adresse /student/classes/{id}',
    juger: (lu) => lu?.lien === true && lu?.adresse === `/student/classes/${lu?.attendu?.id}`,
    montrer: (lu) => ({ lien: lu?.lien, adresse: lu?.adresse }),
  },
  {
    ou: 'reponse', volets: ['lms', 'klassci'], tailles: ['grand', 'telephone'],
    libelle: 'Le serveur rend la fiche à l’apprenant',
    attendu: 'GET /lms/classes/{id}/programme : 200, `lecteur: apprenant`',
    juger: (lu) => lu?.reponse?.statut === 200 && lu?.reponse?.lecteur === 'apprenant',
  },
  {
    ou: 'entete', volets: ['lms', 'klassci'], tailles: ['grand', 'telephone'],
    libelle: 'L’en-tête : le nom de la classe et l’heure de l’école',
    attendu: 'le titre au libellé du serveur ; « Heures affichées » avec le décalage du fuseau du serveur',
    juger: (lu) => chaine(lu?.titre) && lu.titre === lu?.attendu?.libelle && chaine(lu?.fuseau) && chaine(lu?.attendu?.decalage)
      && lu.fuseau.startsWith('Heures affichées : ') && lu.fuseau.includes(`(${lu.attendu.decalage})`),
    montrer: (lu) => ({ titre: lu?.titre, fuseau: lu?.fuseau }),
  },
  {
    ou: 'heure', volets: ['lms', 'klassci'], tailles: ['grand', 'telephone'],
    libelle: 'La séance à venir, à l’heure de l’école',
    attendu: 'son heure dans le fuseau du serveur, et « À venir »',
    juger: (lu) => chaine(lu?.attendu?.heureAVenir) && ligne(lu, 'a_venir')?.heure?.startsWith(lu.attendu.heureAVenir)
      && contient(ligne(lu, 'a_venir')?.puces, 'À venir'),
    montrer: (lu) => ({ ligne: ligne(lu, 'a_venir'), attendue: lu?.attendu?.heureAVenir }),
  },
  {
    ou: 'statuts', volets: ['lms'], tailles: ['grand', 'telephone'],
    libelle: 'Les statuts de l’école LMS, tels que le serveur les rend',
    attendu: 'suivie « Suivie » et « Enregistrement disponible » ; manquée « Manquée » ; non diffusée « Non diffusé » et sa raison ; facultative « Facultatif » et « Non suivie » ; évaluation manquée « Manquée »',
    juger: (lu) => serveur(lu, 'suivie')?.assiduite === 'suivie' && serveur(lu, 'suivie')?.enregistrement === 'disponible'
      && serveur(lu, 'manquee')?.assiduite === 'manquee' && serveur(lu, 'non_diffusee')?.enregistrement === 'non_diffuse'
      && serveur(lu, 'facultative')?.assiduite === 'non_suivie'
      && contient(ligne(lu, 'suivie')?.puces, 'Suivie') && contient(ligne(lu, 'suivie')?.puces, 'Enregistrement disponible')
      && contient(ligne(lu, 'manquee')?.puces, 'Manquée')
      && contient(ligne(lu, 'non_diffusee')?.puces, 'Non diffusé') && ligne(lu, 'non_diffusee')?.raison === true
      && ligne(lu, 'facultative')?.facultatif === true && contient(ligne(lu, 'facultative')?.puces, 'Non suivie')
      && contient(ligne(lu, 'eval_manquee')?.puces, 'Manquée'),
    montrer: (lu) => ({ ecran: lu?.lignes, serveur: lu?.serveur }),
  },
  {
    ou: 'manques', volets: ['lms'], tailles: ['grand', 'telephone'],
    libelle: '« Ce que vous avez manqué » : la séance manquée puis l’évaluation manquée, jamais la facultative',
    attendu: 'parmi les éléments du jeu : [séance manquée, évaluation manquée], dans cet ordre',
    juger: (lu) => Array.isArray(lu?.manques) && JSON.stringify(lu.manques) === JSON.stringify(lu?.attendu?.manques),
    montrer: (lu) => ({ lus: lu?.manques, attendus: lu?.attendu?.manques }),
  },
  {
    ou: 'enregistrement', volets: ['lms'], tailles: ['grand'],
    libelle: '« Voir l’enregistrement » (séance manquée) ouvre la leçon sur SON chapitre',
    attendu: '/student/lessons/{leçon}?chapitre={chapitre} du serveur, et le chapitre affiché est celui-là',
    juger: (lu) => chaine(lu?.enregistrement?.adresse) && lu.enregistrement.adresse === lu?.attendu?.adresseManquee
      && chaine(lu?.enregistrement?.chapitre) && lu.enregistrement.chapitre === lu?.attendu?.chapitreManquee,
    montrer: (lu) => ({ lu: lu?.enregistrement, adresse: lu?.attendu?.adresseManquee, chapitre: lu?.attendu?.chapitreManquee }),
  },
  {
    ou: 'ouvert', volets: ['lms'], tailles: ['grand'],
    libelle: 'De retour sur la fiche, l’enregistrement ouvert se dit',
    attendu: 'le serveur le dit `ouvert`, et le bouton devient « Revoir l’enregistrement »',
    juger: (lu) => lu?.ouvert?.serveur === true && lu?.ouvert?.geste === 'Revoir l’enregistrement',
  },
  {
    ou: 'ficheDeSeance', volets: ['lms'], tailles: ['telephone'],
    libelle: '« Fiche de séance » (séance à venir) mène à la fiche de la séance',
    attendu: '/seances/{id} du serveur, qui affiche son titre',
    juger: (lu) => chaine(lu?.ficheDeSeance?.adresse) && lu.ficheDeSeance.adresse === lu?.attendu?.adresseAVenir && lu.ficheDeSeance.titre === true,
    montrer: (lu) => ({ lu: lu?.ficheDeSeance, adresse: lu?.attendu?.adresseAVenir }),
  },
  {
    ou: 'enregistrementProgramme', volets: ['lms'], tailles: ['telephone'],
    libelle: 'Dans le programme, « Voir l’enregistrement » (séance suivie) ouvre SON chapitre',
    attendu: 'la semaine dépliée au doigt, puis /student/lessons/{leçon}?chapitre={chapitre} et ce chapitre affiché',
    juger: (lu) => chaine(lu?.enregistrement?.adresse) && lu.enregistrement.adresse === lu?.attendu?.adresseSuivie
      && chaine(lu?.enregistrement?.chapitre) && lu.enregistrement.chapitre === lu?.attendu?.chapitreSuivie,
    montrer: (lu) => ({ lu: lu?.enregistrement, adresse: lu?.attendu?.adresseSuivie, chapitre: lu?.attendu?.chapitreSuivie }),
  },
  {
    ou: 'sansAssiduite', volets: ['klassci'], tailles: ['grand', 'telephone'],
    libelle: 'École KLASSCI : aucune assiduité sur une séance ; la séance passée est « Terminée »',
    attendu: 'le serveur ne rend aucune assiduité ; aucune puce Suivie, Manquée, Non suivie ni Absence justifiée',
    juger: (lu) => serveur(lu, 'passee') !== null && serveur(lu, 'passee').assiduite === null
      && Array.isArray(lu?.pucesDesSeances) && lu.pucesDesSeances.length > 0
      && !lu.pucesDesSeances.some((p) => PUCES_D_ASSIDUITE.includes(p)) && contient(ligne(lu, 'passee')?.puces, 'Terminée'),
    montrer: (lu) => ({ puces: lu?.pucesDesSeances, serveur: serveur(lu, 'passee') }),
  },
  {
    ou: 'sansPeriode', volets: ['klassci'], tailles: ['grand', 'telephone'],
    libelle: 'École KLASSCI : aucune période, jamais fabriquée',
    attendu: '`periode: null` rendu, et aucune période à l’écran',
    juger: (lu) => lu?.reponse?.periode === null && lu?.periodeAffichee === false,
    montrer: (lu) => ({ serveur: lu?.reponse?.periode, ecran: lu?.periodeAffichee }),
  },
  {
    ou: 'manquesEvaluations', volets: ['klassci'], tailles: ['grand', 'telephone'],
    libelle: 'École KLASSCI : « Ce que vous avez manqué » ne tient que des évaluations',
    attendu: 'l’évaluation manquée du jeu, et aucune séance',
    juger: (lu) => Array.isArray(lu?.manquesGenres) && lu.manquesGenres.length > 0 && lu.manquesGenres.every((g) => g === 'evaluation')
      && contient(lu?.manques, lu?.attendu?.evaluationManquee),
    montrer: (lu) => ({ genres: lu?.manquesGenres, titres: lu?.manques }),
  },
  {
    ou: 'largeur', volets: ['lms', 'klassci'], tailles: ['telephone'],
    libelle: 'Au téléphone (390 px), la page ne défile pas de côté',
    attendu: 'largeur du document ≤ largeur de la fenêtre',
    juger: (lu) => Number.isFinite(lu?.largeur?.document) && Number.isFinite(lu?.largeur?.fenetre) && lu.largeur.document <= lu.largeur.fenetre,
  },
])

const vide = (v) => v === undefined || v === null || v === ''
  || (typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(vide))

const dire = (lu) => {
  if (vide(lu)) return 'rien de lu'
  return typeof lu === 'string' ? lu : JSON.stringify(lu).slice(0, 400)
}

/** Les constats d'un volet à une taille ; `lu` est la lecture entière de cette taille. */
export function constater(volet, taille, lu) {
  return CONSTATS.filter((c) => c.volets.includes(volet) && c.tailles.includes(taille)).map(({ ou, libelle, attendu, juger, montrer }) => {
    const vert = juger(lu) === true
    return vert ? { libelle, attendu, vert } : { libelle, attendu, vert, lu: dire(montrer ? montrer(lu) : lu?.[ou]) }
  })
}

/** @returns {{ markdown: string, vert: boolean }} */
export function resumeFicheDeClasse(resultats) {
  const lignes = ['### La fiche de classe de l’apprenant, deux volets, 1920 et 390 (#913 F3)', '']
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
  lignes.push('Captures : `captures/fiche-de-classe/{lms,klassci}-fiche_{grand,telephone}_{clair,sombre}.png`, '
    + '`lms-chapitre_{grand,telephone}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

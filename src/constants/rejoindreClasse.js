/**
 * #856 (remarque n° 6 du test 2) — les textes de « Rejoindre une classe », repris TELS QUELS de la maquette validée par
 * le user (15/12). Une seule source : la vue, ses composants et l'outil E2E (e2e/rejoindre-une-classe.mjs, qui les
 * recopie ; égalité verrouillée par tests/unit/rejoindre856.test.js).
 *
 * Seule donnée du serveur dans ces textes : `data.classe.libelle` de POST /me/inscriptions. Sans libellé, le titre
 * retombe sur un texte du front, jamais sur des guillemets vides. Le texte du serveur n'est jamais affiché (C43).
 */

/** L'issue d'un envoi réussi : le statut HTTP et `data.validation` la décident (useJoinClass). */
export const ISSUE = Object.freeze({ rejointe: 'rejointe', enAttente: 'en_attente', dejaInscrit: 'deja_inscrit' })

export const TEXTES_SAISIE = Object.freeze({
  titre: 'Rejoindre une classe',
  consigne: "Saisissez le code d'inscription remis par votre formateur ou par votre école.",
  libelleChamp: "Code d'inscription",
  exemple: 'Ex. 876GVD',
  aide: "Lettres et chiffres, tels qu'ils vous ont été remis.",
  bouton: 'Rejoindre la classe',
  envoi: 'Envoi…',
  note: "Vous n'avez pas de code ? Demandez-le à votre formateur ou à l'administration de votre école.",
})

export const AUTRE_CLASSE = 'Rejoindre une autre classe'

const VOIR_MES_COURS = Object.freeze({ texte: 'Voir mes cours', vers: '/student/courses', plein: true })

/** Par issue : la pastille (couleur du thème), le titre avec et sans libellé, la phrase, les liens (le plein d'abord). */
export const ISSUES = Object.freeze({
  [ISSUE.rejointe]: Object.freeze({
    pastille: 'succes',
    titre: (libelle) => `Vous avez rejoint « ${libelle} »`,
    titreSansLibelle: 'Vous avez rejoint la classe.',
    phrase: 'Vos cours, vos séances et vos évaluations de cette classe sont maintenant dans votre espace.',
    liens: Object.freeze([VOIR_MES_COURS, Object.freeze({ texte: 'Mon emploi du temps', vers: '/student/schedule', plein: false })]),
  }),
  [ISSUE.enAttente]: Object.freeze({
    pastille: 'attente',
    titre: (libelle) => `Demande envoyée pour « ${libelle} »`,
    titreSansLibelle: 'Demande envoyée.',
    phrase: 'Votre demande est enregistrée : elle attend la validation de votre établissement. La classe apparaîtra dans « Mes cours » une fois validée.',
    liens: Object.freeze([Object.freeze({ texte: 'Retour au tableau de bord', vers: '/student/dashboard', plein: false })]),
  }),
  [ISSUE.dejaInscrit]: Object.freeze({
    pastille: 'info',
    titre: (libelle) => `Vous êtes déjà inscrit dans « ${libelle} »`,
    titreSansLibelle: 'Vous êtes déjà inscrit dans cette classe.',
    phrase: "Rien n'a changé : vous trouvez déjà cette classe dans vos cours.",
    liens: Object.freeze([VOIR_MES_COURS]),
  }),
})

/**
 * @param {string} issue une valeur d'ISSUE
 * @param {string|null} libelle le libellé rendu par le serveur, déjà nettoyé (null s'il manque)
 */
export function titreDeLIssue(issue, libelle) {
  const textes = ISSUES[issue]
  return libelle ? textes.titre(libelle) : textes.titreSansLibelle
}

// #778 — la largeur des formulaires MESURÉE au rendu (Chromium), en complément de la garde statique
// (scripts/lib/formulairesPleineLargeur.mjs) : la garde lit le code, cette mesure lit les vraies longueurs, et voit
// aussi un formulaire écrit sans balise attendue ou une borne venue d'ailleurs.
//
// Verdict d'un écran : ROUGE dès qu'une borne de largeur s'applique entre un formulaire visible et sa RÉFÉRENCE (la
// zone de contenu de l'application, la surimpression d'une modale, ou la fenêtre pour une page publique) ; ou dès
// qu'un champ de saisie est borné plus étroit que sa place. La part de la référence occupée par le formulaire est
// relevée pour le rapport, sans juger : le rembourrage d'une carte n'est pas une borne.

/** Les deux tailles mesurées : grand écran et téléphone. */
export const TAILLES = Object.freeze([
  Object.freeze({ nom: 'grand', width: 1920, height: 1080 }),
  Object.freeze({ nom: 'telephone', width: 390, height: 844 }),
])

/**
 * Les écrans à formulaire (inventaire #778). `ouvrir` : les gestes qui font paraître le formulaire (un bouton par son
 * nom accessible, ou un sélecteur). `nonTeste` : un écran que le jeu E2E ne peut pas atteindre — la garde statique le
 * couvre, la raison est écrite au rapport. `facultatif` : le formulaire ne paraît qu'avec une donnée que le jeu ne
 * garantit pas ; absent, l'écran est NON TESTÉ (raison écrite), jamais VERT. `exclu` : un écran dont la largeur n'est
 * plus jugée ici par DÉCISION (raison et issue écrites) ; son verdict est EXCLU, jamais VERT.
 */
const EXCLU_843 = 'décision du user 14/12, #843 : interface d’avant #801 (carte blanche de 28rem sur un dégradé), mesurée par parcours-pages-acces.mjs'
const EXCLU_847 = 'décision du user 14/12, #847 : maquette « Proposition 2 » validée (formulaire de 440px au plus, à côté d’un panneau), mesurée par parcours-ouvrir-une-ecole.mjs'
const EXCLU_856 = 'décision du user 15/12, #856 : maquette « Rejoindre une classe » validée (carte de 480px au plus, centrée), mesurée par parcours-rejoindre-une-classe.mjs'
const EXCLU_867 = 'décision du user 23/12, #867 : la création de classe s’ouvre en fenêtre modale sur la liste, mesurée par parcours-fenetre-classes.mjs'
const EXCLU_867_B = 'décision du user 23/12, #867 : la création de session et de formation s’ouvre en fenêtre modale sur la liste, mesurée par parcours-fenetre-sessions.mjs'
export const ECRANS = Object.freeze([
  { id: 'connexion', compte: 'public', chemin: '/login', exclu: EXCLU_843 },
  { id: 'mot-de-passe-oublie', compte: 'public', chemin: '/forgot-password', exclu: EXCLU_843 },
  { id: 'ouvrir-une-ecole', compte: 'public', chemin: '/ouvrir-une-ecole', exclu: EXCLU_847 },
  { id: 'activation', compte: 'public', chemin: '/activation/:token', nonTeste: 'jeton à usage unique, déjà consommé par le montage : l’écran montre le lien mort, sans formulaire' },
  { id: 'eleve-rejoindre', compte: 'etudiant', chemin: '/student/rejoindre', exclu: EXCLU_856 },
  { id: 'eleve-emargement', compte: 'etudiant', chemin: '/student/emargement' },
  { id: 'eleve-absences', compte: 'etudiant', chemin: '/student/absences', facultatif: 'le formulaire ne paraît qu’avec une absence à justifier' },
  { id: 'eleve-reglages', compte: 'etudiant', chemin: '/student/settings' },
  { id: 'eleve-mot-de-passe', compte: 'etudiant', chemin: '/student/settings', ouvrir: [{ bouton: 'Ouvrir le formulaire de changement de mot de passe' }], modale: true },
  { id: 'enseignant-reglages', compte: 'enseignant', chemin: '/teacher/settings' },
  { id: 'enseignant-disponibilites', compte: 'enseignant', chemin: '/teacher/disponibilites' },
  { id: 'enseignant-evaluation', compte: 'enseignant', chemin: '/teacher/evaluations', ouvrir: [{ bouton: 'Créer une évaluation' }], modale: true },
  { id: 'enseignant-forum', compte: 'enseignant', chemin: '/forum', ouvrir: [{ bouton: 'Nouvelle discussion' }], modale: true },
  { id: 'enseignant-corrections', compte: 'enseignant', chemin: '/teacher/evaluations/:id/corrections', nonTeste: 'la notation ne paraît qu’après le choix d’une copie remise ; le jeu n’en remet aucune' },
  // #787 : le formulaire s'ouvre en panneau, derrière « Nouvel utilisateur ».
  { id: 'admin-comptes', compte: 'admin', chemin: '/admin/users', ouvrir: [{ bouton: 'Nouvel utilisateur' }] },
  // #786 : le formulaire s'ouvre en panneau, derrière « Nouvelle matière ».
  { id: 'admin-matieres', compte: 'admin', chemin: '/admin/matieres', ouvrir: [{ bouton: 'Nouvelle matière' }] },
  { id: 'admin-reglages', compte: 'admin', chemin: '/admin/settings' },
  { id: 'admin-mot-de-passe', compte: 'admin', chemin: '/admin/settings', ouvrir: [{ bouton: 'Ouvrir le formulaire de changement de mot de passe' }], modale: true },
  { id: 'admin-periodes', compte: 'admin', chemin: '/admin/training-sessions', exclu: EXCLU_867_B },
  { id: 'admin-emplois-du-temps', compte: 'admin', chemin: '/admin/emplois-du-temps' },
  { id: 'admin-emploi-du-temps', compte: 'admin', chemin: '/admin/emplois-du-temps/:id', nonTeste: 'le jeu ne crée aucun emploi du temps' },
  { id: 'admin-classes', compte: 'admin', chemin: '/admin/enrolment-codes', exclu: EXCLU_867 },
  { id: 'admin-classe-capacite', compte: 'admin', chemin: '/admin/enrolment-codes', ouvrir: [{ bouton: 'Modifier la capacité' }] },
  { id: 'admin-classe-periode', compte: 'admin', chemin: '/admin/enrolment-codes', ouvrir: [{ bouton: 'Choisir la période' }] },
  { id: 'admin-classe-gestes', compte: 'admin', chemin: '/admin/enrolment-codes', ouvrir: [{ bouton: 'Modifier la classe' }] },
  { id: 'admin-heures', compte: 'admin', chemin: '/admin/heures-enseignants' },
  { id: 'admin-calendrier', compte: 'admin', chemin: '/calendrier', ouvrir: [{ bouton: 'Publier un événement' }] },
  { id: 'admin-rapport', compte: 'admin', chemin: '/admin/dashboard', ouvrir: [{ bouton: 'Générer Rapport' }], modale: true },
  { id: 'admin-seance', compte: 'admin', chemin: '/admin/seances', ouvrir: [{ bouton: 'Nouvelle séance' }], modale: true },
  { id: 'admin-classe-annonce', compte: 'admin', chemin: '/classes/local/:classe', ouvrir: [{ bouton: 'Annonce' }] },
  { id: 'admin-classe-resultats', compte: 'admin', chemin: '/classes/local/:classe', ouvrir: [{ bouton: 'Résultats' }] },
  { id: 'admin-fiche-eleve', compte: 'admin', chemin: '/eleves/:id', nonTeste: 'le jeu n’écrit aucun identifiant d’élève' },
  { id: 'supradmin-institution', compte: 'supradmin', chemin: '/admin/institutions', ouvrir: [{ bouton: 'Nouvelle Institution' }], modale: true },
].map((e) => Object.freeze(e)))

/** Le chemin concret d'un écran, ou null quand le jeu n'a pas la donnée. */
export function cheminConcret(ecran, jeu) {
  if (!ecran.chemin.includes(':')) return ecran.chemin
  if (ecran.chemin.includes(':classe')) return jeu?.classes?.[0] ? ecran.chemin.replace(':classe', jeu.classes[0]) : null
  return null
}

/** Le nom de fichier d'une capture : `formulaires/<écran>_<taille>.png`, identique avant et après. */
export const nomDeCapture = (ecran, taille) => `formulaires/${ecran.id}_${taille.nom}.png`

/**
 * La mesure, exécutée DANS la page (page.evaluate) : elle doit se suffire à elle-même. Pour chaque formulaire visible,
 * la chaîne de ses ancêtres jusqu'à la référence ; un ancêtre est une borne quand sa max-width calculée est plus étroite
 * que la place que lui donne son parent. Puis chaque champ de saisie du formulaire, jugé de même.
 */
export function mesurerLesFormulaires() {
  const px = (v, base) => (v.endsWith('%') ? (parseFloat(v) * base) / 100 : parseFloat(v))
  const place = (el) => {
    const s = getComputedStyle(el)
    return el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
  }
  const nom = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`
  const borne = (el) => {
    const parent = el.parentElement
    if (!parent) return null
    const max = getComputedStyle(el).maxWidth
    if (max === 'none') return null
    const disponible = place(parent)
    const limite = px(max, disponible)
    return limite < disponible - 1 ? { element: nom(el), maxWidth: max, limitePx: Math.round(limite), placePx: Math.round(disponible) } : null
  }
  const reference = (form) => form.closest('.modal-overlay') ?? form.closest('.content-area') ?? document.getElementById('app') ?? document.body
  const visibles = [...document.querySelectorAll('form')].filter((f) => f.getClientRects().length && getComputedStyle(f).visibility !== 'hidden')
  return visibles.map((form) => {
    const ref = reference(form)
    const bornes = []
    // TOUS les ancêtres, du formulaire à la référence INCLUSE : une borne posée sur un parent (une page, une carte, la
    // zone de contenu elle-même) bride le formulaire autant qu'une borne posée sur lui — c'est ce que le relevé avait raté.
    for (let el = form; el; el = el.parentElement) {
      const b = borne(el)
      if (b) bornes.push(b)
      if (el === ref) break
    }
    const champs = [...form.querySelectorAll('input, select, textarea')]
      .filter((c) => c.getClientRects().length && !['checkbox', 'radio', 'hidden', 'file', 'range', 'color', 'submit', 'button', 'reset', 'image'].includes((c.type || '').toLowerCase()))
      .map(borne).filter(Boolean)
    const largeur = form.getBoundingClientRect().width
    return { formulaire: nom(form), largeurPx: Math.round(largeur), part: Math.round((largeur / place(ref)) * 100), bornes, champs }
  })
}

/** Le verdict d'un écran qui n'est pas mesuré (exclu par décision, ou non testé), ou null s'il doit l'être. */
export function verdictSansMesure(ecran) {
  if (ecran.exclu) return { verdict: 'EXCLU', defaut: ecran.exclu }
  if (ecran.nonTeste) return { verdict: 'NON TESTÉ', defaut: ecran.nonTeste }
  return null
}

/** Le verdict d'un écran mesuré à une taille. */
export function verdictDeMesure(ecran, mesures) {
  if (!mesures.length) {
    return ecran.facultatif ? { verdict: 'NON TESTÉ', defaut: `aucun formulaire affiché (${ecran.facultatif})` } : { verdict: 'ROUGE', defaut: 'aucun formulaire visible : l’écran ou son ouverture a changé' }
  }
  const defauts = mesures.flatMap((m) => [
    ...m.bornes.map((b) => `${m.formulaire} : ${b.element} borné à ${b.limitePx}px (max-width: ${b.maxWidth}) sur ${b.placePx}px`),
    ...m.champs.map((b) => `${m.formulaire} : champ ${b.element} borné à ${b.limitePx}px (max-width: ${b.maxWidth}) sur ${b.placePx}px`),
  ])
  return defauts.length ? { verdict: 'ROUGE', defaut: defauts.join(' ; ') } : { verdict: 'VERT', defaut: null }
}

/** Le résumé Markdown : une ligne par écran et par taille. */
export function resumeMarkdown(resultats) {
  const compte = (v) => resultats.filter((r) => r.verdict === v).length
  // Une remarque (un geste contourné, p. ex. un bouton couvert au téléphone) est dite à côté du défaut, jamais tue.
  const defaut = (r) => [r.defaut, r.remarque && `remarque : ${r.remarque}`].filter(Boolean).join(' — ')
  const lignes = resultats.map((r) => `| ${r.ecran} | ${r.taille} | ${r.verdict} | ${r.parts ?? '—'} | ${defaut(r)} | ${r.capture ?? '—'} |`)
  return [
    `### #778 — largeur des formulaires au rendu : ${compte('VERT')} VERT, ${compte('ROUGE')} ROUGE, ${compte('NON TESTÉ')} NON TESTÉ, ${compte('EXCLU')} EXCLU`,
    '',
    '| Écran | Taille | Verdict | Part de la page (%) | Défaut | Capture |',
    '|---|---|---|---|---|---|',
    ...lignes,
    '',
  ].join('\n')
}

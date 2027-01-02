// #847 — /ouvrir-une-ecole selon la maquette « Proposition 2 » validée par le user (14/12, remarque 2 du test 2) : les
// parties PURES du parcours (testées dans tests/unit/e2eOuvrirEcole847.test.js). Le parcours lui-même est
// parcours-ouvrir-une-ecole.mjs.
//
// Ce qui est jugé, dans chaque état (formulaire, erreurs, envoyée), chaque thème du système et chaque taille :
//   (a) la mise en page : à partir de 1024px, l'écran coupé en deux (panneau bleu fluide, 360 à 600px ; colonne de
//       440px au plus, centrée) ; au téléphone, le bandeau bleu en haut, le formulaire, puis « Comment ça se passe » et
//       « Ce que votre école aura » dessous ; jamais de défilement horizontal ni de texte coupé ;
//   (b) le contraste : chaque texte ≥ 4,5:1 sur son premier fond opaque, chaque bordure de champ ≥ 3:1 sur son fond ;
//   (c) l'accessibilité : 4 champs visibles, la partie facultative derrière aria-expanded ; aria-invalid et
//       aria-describedby sur chaque champ en erreur ; l'encadré role="alert" et ses liens ; l'écran role="status" ;
//   (d) les couleurs relevées sont les MÊMES en clair et en sombre : la page garde ses couleurs propres ;
//   (e) #865 (recette du 22/12), avant l'envoi : le titre « Demander un espace pour mon école », le téléphone SEUL
//       derrière son bouton (le code d'école souhaité est retiré, décision du 23/12), l'exemple de la recette sous
//       « Formations prévues », le conseil des courriers indésirables ; la demande envoyée ne porte que les champs saisis.
//   (f) #865 E01 (décision du user du 01/01/2027) : deux blocs, « Vos coordonnées » (nom, e-mail, téléphone) puis « Votre
//       école » (nom, type, formations) ; le type d'établissement, OBLIGATOIRE, en boutons radio groupés sous leur légende,
//       les 5 libellés de la décision, aucun coché d'avance ; « Autre (préciser) » fait paraître la précision, un autre
//       type la retire, et elle ne part jamais hors « Autre ».
import { CONTRASTE_TEXTE_MIN, SCHEMAS, contrasteDuTexte, controlerLesContrastes } from './pages-acces.mjs'

export { CONTRASTE_TEXTE_MIN, SCHEMAS, controlerLesContrastes }

export const CHEMIN = '/ouvrir-une-ecole'

/** 1024 : le plus petit écran coupé en deux (décision de la superviseure, 14/12). */
export const TAILLES_847 = Object.freeze([
  Object.freeze({ nom: 'grand', width: 1920, height: 1080 }),
  Object.freeze({ nom: 'portable', width: 1024, height: 768 }),
  Object.freeze({ nom: 'telephone', width: 390, height: 844 }),
])
export const COUPE_MIN = 1024

export const ETATS = Object.freeze(['formulaire', 'erreurs', 'envoyee'])

/** Le bleu du panneau et du bandeau de la maquette (#1e3a8a). */
export const PANNEAU = 'rgb(30, 58, 138)'
export const PANNEAU_MIN = 360
export const PANNEAU_MAX = 600
export const PANNEAU_PART = 0.42
/** La colonne du formulaire (440px) ; le bloc de la demande envoyée (480px). */
export const COLONNE_MAX = Object.freeze({ formulaire: 440, erreurs: 440, envoyee: 480 })
export const BORDURE_MIN = 3

export const CHAMPS_VISIBLES = Object.freeze(['nom_demandeur', 'email_demandeur', 'nom_ecole', 'type_etablissement', 'usage_prevu'])
export const CHAMPS_FACULTATIFS = Object.freeze(['telephone_demandeur'])

/** (e) #865 : ce que la page dit avant l'envoi (recette du 22/12 : E02, E03, E04 minimal, le titre de la connexion). */
export const ATTENDU_865 = Object.freeze({
  titre: 'Demander un espace pour mon école',
  bouton: 'Ajouter un téléphone (facultatif)',
  exemple: 'Par exemple : BTS informatique, deux classes de première année…',
  conseil: 'Rien reçu ? Regardez dans les courriers indésirables avant de refaire une demande.',
})

/** L'état « erreurs » de la maquette : ce qui est saisi, et ce qui doit être signalé. */
export const SAISIE_ERREURS = Object.freeze({
  nom_demandeur: 'Awa Koné',
  email_demandeur: 'direction@monecole',
  nom_ecole: "Institut Supérieur d'Abidjan",
  usage_prevu: 'Licence',
})
/** #865 E01 : le type n'est pas choisi dans cet état ; il est exigé, donc accusé entre l'e-mail et les formations. */
export const ERREURS_ATTENDUES = Object.freeze(['email_demandeur', 'type_etablissement', 'usage_prevu'])
/** Les messages de la maquette, sous leur champ. */
export const MESSAGES_ATTENDUS = Object.freeze({
  email_demandeur: 'Adresse incomplète : il manque la fin, par exemple « .ci » ou « .com ».',
  type_etablissement: 'Choisissez le type de votre établissement.',
  usage_prevu: 'Décrivez-les en 10 caractères au moins.',
})

/**
 * Une demande valide ; l'adresse est propre au thème (deux vrais envois, sur le serveur E2E seulement). #865 E01 : en
 * clair, « Autre » et sa précision ; en sombre, « Lycée ou collège », choisi APRÈS un détour par « Autre » (DETOUR_AUTRE) :
 * la précision saisie puis abandonnée ne doit pas partir (le serveur la refuserait).
 */
export function saisieValide(theme) {
  return {
    nom_demandeur: 'Awa Koné',
    email_demandeur: `e2e-847-${theme}@e2e.test`,
    nom_ecole: "Institut Supérieur d'Abidjan",
    usage_prevu: 'Licence informatique et BTS gestion, en ligne',
    ...(theme === 'clair'
      ? { type_etablissement: 'autre', type_etablissement_precision: 'École de langues et de bureautique' }
      : { type_etablissement: 'lycee_ou_college' }),
  }
}
export const DETOUR_AUTRE = Object.freeze({ type_etablissement: 'autre', type_etablissement_precision: 'Précision abandonnée' })

/** (f) #865 E01 : ce que la page doit montrer, écrit EN CLAIR (décision du user du 01/01/2027, lms_backend#1981). */
export const ATTENDU_E01 = Object.freeze({
  blocs: Object.freeze([
    Object.freeze({ titre: 'Vos coordonnées', champs: Object.freeze(['nom_demandeur', 'email_demandeur', 'telephone_demandeur']) }),
    Object.freeze({ titre: 'Votre école', champs: Object.freeze(['nom_ecole', 'type_etablissement', 'usage_prevu']) }),
  ]),
  legende: "Type d'établissement",
  types: Object.freeze([
    Object.freeze(['universite_ou_grande_ecole', 'Université ou grande école']),
    Object.freeze(['superieur_prive', "Établissement d'enseignement supérieur privé (BTS, licence)"]),
    Object.freeze(['lycee_ou_college', 'Lycée ou collège']),
    Object.freeze(['centre_de_formation_professionnelle', 'Centre de formation professionnelle']),
    Object.freeze(['autre', 'Autre (préciser)']),
  ]),
  precision: "Précisez le type d'établissement",
})

/**
 * La 422 SIMULÉE (page.route, déclarée) : un client qui recopie les règles du serveur ne peut en provoquer une vraie.
 * Elle accuse le téléphone, le seul champ facultatif depuis #865 : la partie facultative, refermée avant l'envoi, doit
 * se rouvrir sur le champ accusé.
 */
export const TELEPHONE_422 = '+225 07 00 00 00 00'
export const REPONSE_422 = Object.freeze({
  message: 'The given data was invalid.',
  errors: Object.freeze({ telephone_demandeur: Object.freeze(['Ce numéro de téléphone est refusé.']) }),
})

export function nomDeCapture(etat, theme, taille) {
  return `ouvrir-une-ecole/${etat}_${theme}_${taille}.png`
}
export const CAPTURE_422 = 'ouvrir-une-ecole/422_clair_grand.png'
/** #865 E01 : « Autre » choisi et sa précision à l'écran, au téléphone, un par thème (avant le vrai envoi). */
export function nomDeCaptureAutre(theme) {
  return `ouvrir-une-ecole/autre_${theme}_telephone.png`
}
export const CAPTURES_ATTENDUES = ETATS.length * SCHEMAS.length * TAILLES_847.length + 1 + SCHEMAS.length

/** La largeur attendue du panneau : clamp(360px, 42 %, 600px) de la fenêtre. */
export function largeurDuPanneau(fenetre) {
  return Math.min(PANNEAU_MAX, Math.max(PANNEAU_MIN, fenetre * PANNEAU_PART))
}

/**
 * (a) La mise en page.
 * @param {{ fenetre: number, debordement: boolean, coupes: string[],
 *   panneau: null|{ fond: string, largeur: number, gauche: number },
 *   bandeau: null|{ fond: string, haut: number },
 *   colonne: null|{ largeur: number, gauche: number, droite: number },
 *   zone: null|{ gauche: number, droite: number },
 *   sections: null|{ etapes: boolean, atouts: boolean } }} mesure
 * @param {'formulaire'|'erreurs'|'envoyee'} etat
 */
export function controlerLaMiseEnPage(mesure, etat) {
  const defauts = []
  const coupe = mesure.fenetre >= COUPE_MIN
  if (coupe) {
    if (!mesure.panneau) defauts.push('écran non coupé en deux : aucun panneau visible à gauche')
    else {
      if (mesure.panneau.fond !== PANNEAU) defauts.push(`panneau de fond ${mesure.panneau.fond}, attendu ${PANNEAU}`)
      const attendue = largeurDuPanneau(mesure.fenetre)
      if (Math.abs(mesure.panneau.largeur - attendue) > 1) defauts.push(`panneau large de ${Math.round(mesure.panneau.largeur)}px, attendu ${Math.round(attendue)}px`)
      if (mesure.panneau.gauche > 1) defauts.push(`panneau décollé du bord gauche (${Math.round(mesure.panneau.gauche)}px)`)
    }
    if (mesure.bandeau) defauts.push('un bandeau de téléphone visible sur un écran coupé en deux')
  } else {
    if (mesure.panneau) defauts.push('un panneau latéral visible au téléphone')
    if (!mesure.bandeau) defauts.push('aucun bandeau bleu en haut')
    else {
      if (mesure.bandeau.fond !== PANNEAU) defauts.push(`bandeau de fond ${mesure.bandeau.fond}, attendu ${PANNEAU}`)
      if (mesure.bandeau.haut > 1) defauts.push(`bandeau à ${Math.round(mesure.bandeau.haut)}px du haut`)
    }
    if (etat !== 'envoyee' && !(mesure.sections?.etapes && mesure.sections?.atouts)) {
      defauts.push('« Comment ça se passe » et « Ce que votre école aura » absents sous le formulaire')
    }
  }
  if (!mesure.colonne) defauts.push(etat === 'envoyee' ? 'aucun bloc role="status"' : 'aucun formulaire')
  else {
    const max = COLONNE_MAX[etat]
    if (mesure.colonne.largeur > max + 0.5) defauts.push(`colonne large de ${Math.round(mesure.colonne.largeur)}px (${max}px au plus)`)
    if (mesure.zone && Math.abs((mesure.colonne.gauche - mesure.zone.gauche) - (mesure.zone.droite - mesure.colonne.droite)) > 2) {
      defauts.push(`colonne non centrée (${Math.round(mesure.colonne.gauche - mesure.zone.gauche)}px à gauche, ${Math.round(mesure.zone.droite - mesure.colonne.droite)}px à droite)`)
    }
  }
  if (mesure.debordement) defauts.push('défilement horizontal')
  if (mesure.coupes?.length) defauts.push(`${mesure.coupes.length} texte(s) coupé(s) : ${mesure.coupes.slice(0, 3).map((t) => `« ${t.slice(0, 30)} »`).join(', ')}`)
  return defauts.join(' ; ') || null
}

/**
 * (b) Chaque bordure de champ visible ≥ 3:1 sur le fond qui l'entoure (WCAG 1.4.11).
 * @param {{ id: string, bordure: string, fond: string|null }[]} bordures
 */
export function controlerLesBordures(bordures) {
  if (!bordures.length) return { defaut: 'aucun champ mesuré', pire: null }
  const lues = bordures.map((b) => ({ ...b, rapport: contrasteDuTexte({ couleur: b.bordure, fond: b.fond }) }))
  const pire = [...lues].filter((b) => b.rapport !== null).sort((x, y) => x.rapport - y.rapport)[0] ?? null
  const faibles = lues.filter((b) => b.rapport === null || b.rapport < BORDURE_MIN)
  const defaut = faibles.length
    ? `${faibles.length} bordure(s) sous 3:1 : ${faibles.map((b) => `#${b.id} ${b.rapport ?? 'non mesurable'}:1 (${b.bordure} sur ${b.fond})`).join(' ; ')}`
    : null
  return { defaut, pire: pire && { id: pire.id, rapport: pire.rapport } }
}

/**
 * (c) Les champs de l'état « formulaire » : les 4 exigés visibles, les facultatifs cachés derrière un bouton fermé.
 * @param {{ visibles: string[], facultatifs: null|{ expanded: string|null, zoneCachee: boolean } }} mesure
 */
export function controlerLesChamps(mesure) {
  const defauts = []
  const visibles = [...mesure.visibles].sort()
  if (JSON.stringify(visibles) !== JSON.stringify([...CHAMPS_VISIBLES].sort())) {
    defauts.push(`champs visibles : ${visibles.join(', ') || 'aucun'} ; attendus : ${CHAMPS_VISIBLES.join(', ')}`)
  }
  if (!mesure.facultatifs) defauts.push('aucun bouton aria-expanded pour le téléphone')
  else {
    if (mesure.facultatifs.expanded !== 'false') defauts.push(`bouton des facultatifs : aria-expanded = « ${mesure.facultatifs.expanded} »`)
    if (!mesure.facultatifs.zoneCachee) defauts.push('la zone des facultatifs (aria-controls) n’est pas cachée')
  }
  return defauts.join(' ; ') || null
}

/**
 * (c) Les erreurs : chaque champ attendu porte aria-invalid="true" et son aria-describedby désigne un message ; aucun
 * autre champ n'est accusé ; l'encadré role="alert" compte les champs et pointe vers chacun.
 * @param {{ invalides: string[], descriptions: Record<string, string>, alerte: null|{ texte: string, liens: string[] } }} mesure
 * @param {readonly string[]} attendus
 * @param {Record<string, string>} [messages] message exact attendu, par champ
 */
export function controlerLesErreurs(mesure, attendus, messages = {}) {
  const defauts = []
  const invalides = [...mesure.invalides].sort()
  if (JSON.stringify(invalides) !== JSON.stringify([...attendus].sort())) {
    defauts.push(`aria-invalid sur : ${invalides.join(', ') || 'aucun champ'} ; attendu sur : ${attendus.join(', ')}`)
  }
  for (const id of attendus) {
    const texte = mesure.descriptions[id]
    if (!texte) defauts.push(`#${id} : aria-describedby ne désigne aucun message`)
    else if (messages[id] && !texte.includes(messages[id])) defauts.push(`#${id} : « ${texte} » au lieu de « ${messages[id]} »`)
  }
  if (!mesure.alerte) defauts.push('aucun encadré role="alert"')
  else {
    const n = attendus.length
    const compte = `${n} champ${n > 1 ? 's' : ''} à corriger`
    if (!mesure.alerte.texte.includes(compte)) defauts.push(`l’encadré ne dit pas « ${compte} » : « ${mesure.alerte.texte.slice(0, 80)} »`)
    const liens = attendus.map((id) => `#${id}`)
    if (JSON.stringify(mesure.alerte.liens) !== JSON.stringify(liens)) defauts.push(`liens de l’encadré : ${mesure.alerte.liens.join(', ') || 'aucun'} ; attendus : ${liens.join(', ')}`)
  }
  return defauts.join(' ; ') || null
}

/**
 * (c) La demande envoyée : un écran role="status" qui nomme l'école et l'adresse, l'étape 1 terminée, le retour.
 * @param {null|{ texte: string, etape1: string, retour: boolean }} statut
 * @param {{ nom_ecole: string, email_demandeur: string }} saisie
 */
export function controlerLEnvoi(statut, saisie) {
  if (!statut) return 'aucun écran role="status" après l’envoi'
  const defauts = []
  if (!statut.texte.includes(saisie.nom_ecole)) defauts.push(`l’école « ${saisie.nom_ecole} » n’est pas nommée`)
  if (!statut.texte.includes(saisie.email_demandeur)) defauts.push(`l’adresse ${saisie.email_demandeur} n’est pas rappelée`)
  if (!/Étape terminée/.test(statut.etape1)) defauts.push(`l’étape 1 n’est pas dite terminée : « ${statut.etape1.slice(0, 60)} »`)
  if (!/courriers indésirables/.test(statut.texte)) defauts.push('pas de conseil sur les courriers indésirables')
  if (!statut.retour) defauts.push('pas de lien « Retour à la connexion »')
  return defauts.join(' ; ') || null
}

/**
 * (e) #865, avant l'envoi (états formulaire et erreurs) : le seul titre visible, le bouton des facultatifs et le seul
 * téléphone derrière lui, l'exemple des formations, le conseil des courriers indésirables parmi les textes visibles.
 * @param {{ titres: string[], facultatifs: null|{ libelle: string, champs: string[] }, exemple: null|string,
 *   textes: { texte: string }[] }} mesure
 */
export function controlerLaDemande(mesure) {
  const defauts = []
  if (JSON.stringify(mesure.titres) !== JSON.stringify([ATTENDU_865.titre])) {
    defauts.push(`titre visible : ${mesure.titres.map((t) => `« ${t} »`).join(', ') || 'aucun'} ; attendu : « ${ATTENDU_865.titre} »`)
  }
  if (!mesure.facultatifs) defauts.push('aucun bouton aria-expanded')
  else {
    if (mesure.facultatifs.libelle !== ATTENDU_865.bouton) defauts.push(`bouton : « ${mesure.facultatifs.libelle} » au lieu de « ${ATTENDU_865.bouton} »`)
    if (JSON.stringify(mesure.facultatifs.champs) !== JSON.stringify(CHAMPS_FACULTATIFS)) {
      defauts.push(`champs facultatifs : ${mesure.facultatifs.champs.join(', ') || 'aucun'} ; attendu : ${CHAMPS_FACULTATIFS.join(', ')}`)
    }
  }
  if (mesure.exemple !== ATTENDU_865.exemple) defauts.push(`exemple des formations : « ${mesure.exemple ?? 'aucun'} »`)
  if (!mesure.textes.some((t) => t.texte === ATTENDU_865.conseil)) defauts.push('pas de conseil sur les courriers indésirables avant l’envoi')
  return defauts.join(' ; ') || null
}

/**
 * (e) #865 : le corps du VRAI POST porte les seuls champs saisis, valeur pour valeur ; jamais `slug_souhaite`.
 * @param {null|Record<string, unknown>} charge le corps lu (null si aucun POST n'a été vu ou s'il n'est pas du JSON)
 * @param {Record<string, string>} saisie
 */
export function controlerLaCharge(charge, saisie) {
  if (!charge || typeof charge !== 'object' || Array.isArray(charge)) return 'aucune demande POST lue'
  const defauts = []
  const cles = Object.keys(charge).sort()
  const attendues = Object.keys(saisie).sort()
  if (JSON.stringify(cles) !== JSON.stringify(attendues)) defauts.push(`clés envoyées : ${cles.join(', ') || 'aucune'} ; attendues : ${attendues.join(', ')}`)
  for (const cle of attendues) if (cle in charge && charge[cle] !== saisie[cle]) defauts.push(`${cle} : « ${charge[cle]} » au lieu de « ${saisie[cle]} »`)
  return defauts.join(' ; ') || null
}

/**
 * (f) #865 E01, état « formulaire » : les deux blocs (titre et champs, par leur attribut name, dans l'ordre), puis le
 * type : un groupe sous sa légende, exigé, les 5 types dans l'ordre avec leurs libellés, aucun coché ; la précision
 * absente tant qu'« Autre » n'est pas choisi.
 * @param {{ blocs: { titre: string|null, champs: string[] }[],
 *   type: null|{ legende: string|null, requis: boolean, options: { valeur: string, libelle: string, coche: boolean }[] },
 *   precision: { visible: boolean, libelle: string|null } }} mesure
 */
export function controlerE01(mesure) {
  const defauts = []
  const blocs = JSON.stringify(mesure.blocs.map((b) => ({ titre: b.titre, champs: b.champs })))
  if (blocs !== JSON.stringify(ATTENDU_E01.blocs)) {
    defauts.push(`blocs : ${mesure.blocs.map((b) => `« ${b.titre ?? 'sans titre'} » (${b.champs.join(', ')})`).join(' puis ') || 'aucun'}`)
  }
  const t = mesure.type
  if (!t) defauts.push('aucun groupe de boutons radio pour le type d’établissement')
  else {
    if (t.legende !== ATTENDU_E01.legende) defauts.push(`légende du type : « ${t.legende ?? 'aucune'} »`)
    if (!t.requis) defauts.push('le type n’est pas annoncé comme exigé')
    const lues = JSON.stringify(t.options.map((o) => [o.valeur, o.libelle]))
    if (lues !== JSON.stringify(ATTENDU_E01.types)) defauts.push(`types : ${t.options.map((o) => `${o.valeur} « ${o.libelle} »`).join(', ') || 'aucun'}`)
    const coches = t.options.filter((o) => o.coche).map((o) => o.valeur)
    if (coches.length) defauts.push(`type coché d’avance : ${coches.join(', ')}`)
  }
  if (mesure.precision?.visible) defauts.push('la précision se montre sans « Autre »')
  return defauts.join(' ; ') || null
}

/**
 * (f) #865 E01 : « Autre » fait paraître la précision sous son libellé ; un autre type choisi ensuite la retire.
 * @param {null|{ visible: boolean, libelle: string|null }} apresAutre
 * @param {null|{ visible: boolean, libelle: string|null }} apresUnAutreType
 */
export function controlerLaPrecision(apresAutre, apresUnAutreType) {
  const defauts = []
  if (!apresAutre?.visible) defauts.push('« Autre (préciser) » choisi : aucune précision ne paraît')
  else if (apresAutre.libelle !== ATTENDU_E01.precision) defauts.push(`précision libellée « ${apresAutre.libelle ?? 'sans libellé'} »`)
  if (!apresUnAutreType || apresUnAutreType.visible) defauts.push('un autre type choisi : la précision reste à l’écran')
  return defauts.join(' ; ') || null
}

/**
 * (d) La signature des couleurs d'une situation : textes (couleur sur fond), bordures de champ, panneau et bandeau.
 * @param {{ textes: { texte: string, couleur: string, fond: string|null }[], bordures: { id: string, bordure: string, fond: string|null }[],
 *   panneau: null|{ fond: string }, bandeau: null|{ fond: string } }} mesure
 */
export function signatureDesCouleurs(mesure) {
  return [
    `panneau ${mesure.panneau?.fond ?? '-'}`,
    `bandeau ${mesure.bandeau?.fond ?? '-'}`,
    // L'adresse saisie est propre au thème (deux vrais envois) : elle est neutralisée, seules les couleurs comptent.
    ...mesure.textes.map((t) => `texte « ${t.texte.replace(/e2e-847-(clair|sombre)/g, 'e2e-847-*').slice(0, 40)} » ${t.couleur} sur ${t.fond ?? '-'}`),
    ...mesure.bordures.map((b) => `champ #${b.id} ${b.bordure} sur ${b.fond ?? '-'}`),
  ]
}

/** (d) Les deux thèmes donnent-ils la même page ? Les premières différences, sinon null. */
export function comparerLesThemes(clair, sombre) {
  if (!clair || !sombre) return 'une des deux situations n’a pas été mesurée'
  const differences = []
  const n = Math.max(clair.length, sombre.length)
  for (let i = 0; i < n; i++) if (clair[i] !== sombre[i]) differences.push(`clair « ${clair[i] ?? '(rien)'} » / sombre « ${sombre[i] ?? '(rien)'} »`)
  return differences.length ? `${differences.length} différence(s) entre clair et sombre : ${differences.slice(0, 3).join(' ; ')}` : null
}

/** Le résumé lisible du parcours. */
export function resumeMarkdown(controles, captures) {
  const rouges = controles.filter((c) => c.verdict === 'ROUGE').length
  return [
    `### #847, #865 — /ouvrir-une-ecole, maquette « Proposition 2 » et recette du 22/12 : ${controles.length} contrôles, ${rouges} ROUGE`,
    '',
    '| Contrôle | Verdict | Défaut | Mesure |',
    '|---|---|---|---|',
    ...controles.map((c) => `| ${c.controle} | ${c.verdict} | ${c.defaut ?? ''} | ${c.mesure ?? ''} |`),
    '',
    `## Captures (${captures.length})`,
    '',
    ...captures.map((c) => `- ${c}`),
    '',
  ].join('\n')
}

// #856 (remarque n° 6 du test 2) — les constats du parcours « Rejoindre une classe » selon la maquette validée par le
// user (15/12), purs pour être testés (tests/unit/e2eRejoindre856.test.js). Le parcours est
// e2e/parcours-rejoindre-une-classe.mjs.
//
// La page a cinq états, chacun produit par le VRAI serveur E2E (jamais la prod) :
//   - saisie       : la page ouverte ;
//   - refuse       : un code qui n'ouvre aucune classe (404) ; l'erreur est sous le champ, le champ est invalide ;
//   - rejointe     : 201, `validation: 'validee'` ; le titre porte le `libelle` rendu par le serveur ;
//   - deja_inscrit : 200, le même code redonné ;
//   - en_attente   : 201, `validation: 'en_attente'` (réglage d'école `inscriptions_a_valider`).
// Chaque état est jugé sur ses textes (ceux de la maquette, mot pour mot), ses liens, la carte (480px au plus, centrée
// dans sa zone, aucun défilement horizontal au téléphone) et le contraste de chaque texte (≥ 4,5:1).
//
// Les textes sont RECOPIÉS de src/constants/rejoindreClasse.js : l'outil est copié seul en CI. Leur égalité avec le
// front est verrouillée par tests/unit/rejoindre856.test.js.
import { CONTRASTE_TEXTE_MIN, contrasteDuTexte } from './pages-acces.mjs'

export const CHEMIN = '/student/rejoindre'
export const CARTE_LARGEUR_MAX = 481
export const CODE_INCONNU = 'Ce code ne correspond à aucune classe. Vérifiez-le auprès de votre formateur.'
// Bornes Unicode : `\b` ne voit pas une lettre accentuée (« élève » ne serait jamais trouvé).
export const MOTS_INTERDITS = Object.freeze([/(?<!\p{L})élèves?(?!\p{L})/iu, /(?<!\p{L})étudiant(?:e|s|es)?(?!\p{L})/iu])

export const TAILLES_856 = Object.freeze([
  Object.freeze({ nom: 'grand', width: 1920, height: 1080 }),
  Object.freeze({ nom: 'telephone', width: 390, height: 844 }),
])
export const THEMES_856 = Object.freeze([Object.freeze({ nom: 'sombre', sombre: true }), Object.freeze({ nom: 'clair', sombre: false })])
export const ETATS = Object.freeze(['saisie', 'refuse', 'rejointe', 'deja_inscrit', 'en_attente'])

export const SAISIE = Object.freeze({
  titre: 'Rejoindre une classe',
  consigne: "Saisissez le code d'inscription remis par votre formateur ou par votre école.",
  libelleChamp: "Code d'inscription",
  aide: "Lettres et chiffres, tels qu'ils vous ont été remis.",
  bouton: 'Rejoindre la classe',
  note: "Vous n'avez pas de code ? Demandez-le à votre formateur ou à l'administration de votre école.",
})
export const AUTRE_CLASSE = 'Rejoindre une autre classe'

/** Ce que dit chaque issue, pour une classe dont le serveur a rendu le `libelle`. */
export function issueAttendue(etat, libelle) {
  if (etat === 'rejointe') {
    return {
      titre: `Vous avez rejoint « ${libelle} »`,
      phrase: 'Vos cours, vos séances et vos évaluations de cette classe sont maintenant dans votre espace.',
      liens: [{ texte: 'Voir mes cours', vers: '/student/courses' }, { texte: 'Mon emploi du temps', vers: '/student/schedule' }],
    }
  }
  if (etat === 'en_attente') {
    return {
      titre: `Demande envoyée pour « ${libelle} »`,
      phrase: 'Votre demande est enregistrée : elle attend la validation de votre établissement. La classe apparaîtra dans « Mes cours » une fois validée.',
      liens: [{ texte: 'Retour au tableau de bord', vers: '/student/dashboard' }],
    }
  }
  if (etat === 'deja_inscrit') {
    return {
      titre: `Vous êtes déjà inscrit dans « ${libelle} »`,
      phrase: "Rien n'a changé : vous trouvez déjà cette classe dans vos cours.",
      liens: [{ texte: 'Voir mes cours', vers: '/student/courses' }],
    }
  }
  return null
}

/** Le nom d'une capture, le même avant et après : `rejoindre-une-classe/<état>_<taille>_<thème>.png`. */
export const nomDeCapture = (etat, taille, theme) => `rejoindre-une-classe/${etat}_${taille}_${theme}.png`

const court = (v) => String(v ?? '(rien)').replace(/\s+/g, ' ').trim().slice(0, 200) || '(rien)'

/**
 * Les constats d'une lecture de la page, dans un état, à une taille et dans un thème.
 * @param {string} etat
 * @param {{ titre: string|null, textes: { texte: string, couleur: string, fond: string|null }[], texteCarte: string,
 *   liens: { texte: string, vers: string }[], boutons: string[], alerte: string, statut: string,
 *   champ: null|{ invalide: string|null, decritPar: string|null, valeur: string, focalise: boolean },
 *   carte: null|{ largeur: number, gauche: number, droite: number }, zone: null|{ gauche: number, droite: number },
 *   debordement: number }} lu
 * @param {{ taille: string, libelle?: string }} contexte
 * @returns {{ libelle: string, vert: boolean, lu?: string }[]}
 */
export function constater(etat, lu, { taille, libelle = '' }) {
  const constat = (texte, vert, valeur) => ({ libelle: texte, vert: Boolean(vert), ...(vert ? {} : { lu: court(valeur) }) })
  const contient = (attendu) => lu.textes.some((t) => t.texte === attendu)
  const out = []
  if (etat === 'saisie' || etat === 'refuse') {
    out.push(constat(`le titre est « ${SAISIE.titre} »`, lu.titre === SAISIE.titre, lu.titre))
    for (const cle of ['consigne', 'libelleChamp', 'note']) out.push(constat(`la page dit « ${SAISIE[cle]} »`, contient(SAISIE[cle]), lu.texteCarte))
    out.push(constat(`le bouton dit « ${SAISIE.bouton} »`, lu.boutons.includes(SAISIE.bouton), lu.boutons.join(' | ')))
    if (etat === 'saisie') {
      out.push(constat(`l’aide « ${SAISIE.aide} » est sous le champ`, contient(SAISIE.aide), lu.texteCarte))
      out.push(constat('aucune erreur à l’ouverture', lu.alerte === '', lu.alerte))
      out.push(constat('le champ n’est pas invalide', lu.champ?.invalide !== 'true', lu.champ?.invalide))
    } else {
      out.push(constat(`l’erreur dit « ${CODE_INCONNU} »`, lu.alerte === CODE_INCONNU, lu.alerte))
      out.push(constat('le champ est invalide et décrit par l’erreur', lu.champ?.invalide === 'true' && lu.champ?.decritPar === 'join-erreur', `${lu.champ?.invalide} / ${lu.champ?.decritPar}`))
      out.push(constat('l’erreur remplace l’aide sous le champ', !contient(SAISIE.aide), lu.texteCarte))
    }
  } else {
    const attendu = issueAttendue(etat, libelle)
    out.push(constat(`le titre est « ${attendu.titre} »`, lu.titre === attendu.titre, lu.titre))
    out.push(constat('la phrase de la maquette est dite', contient(attendu.phrase), lu.texteCarte))
    for (const lien of attendu.liens) {
      out.push(constat(`le lien « ${lien.texte} » mène à ${lien.vers}`, lu.liens.some((l) => l.texte === lien.texte && l.vers === lien.vers), lu.liens.map((l) => `${l.texte} → ${l.vers}`).join(' | ')))
    }
    out.push(constat(`« ${AUTRE_CLASSE} » est offert`, lu.boutons.includes(AUTRE_CLASSE), lu.boutons.join(' | ')))
    out.push(constat('l’issue est annoncée (role="status")', lu.statut.includes(attendu.titre), lu.statut))
    out.push(constat('aucune erreur affichée', lu.alerte === '', lu.alerte))
  }
  const interdit = MOTS_INTERDITS.map((re) => lu.texteCarte.match(re)?.[0]).find(Boolean)
  out.push(constat('« apprenant » : ni « élève » ni « étudiant » dans la carte', !interdit, interdit))
  out.push(...constaterLaCarte(lu, taille))
  const illisibles = lu.textes.map((t) => ({ ...t, rapport: contrasteDuTexte(t) })).filter((t) => t.rapport === null || t.rapport < CONTRASTE_TEXTE_MIN)
  out.push(constat(`chaque texte se lit (≥ ${CONTRASTE_TEXTE_MIN}:1)`, lu.textes.length > 0 && illisibles.length === 0,
    lu.textes.length ? illisibles.map((t) => `« ${t.texte.slice(0, 40)} » ${t.rapport ?? 'non mesurable'}:1 (${t.couleur} sur ${t.fond})`).join(' ; ') : 'aucun texte lu'))
  return out
}

/** La carte de la maquette : 480px au plus, centrée dans sa zone en grand écran ; aucun défilement horizontal. */
function constaterLaCarte(lu, taille) {
  const out = []
  const { carte, zone } = lu
  if (!carte) return [{ libelle: 'la carte de la maquette est affichée', vert: false, lu: 'aucune carte' }]
  out.push({ libelle: `la carte est large de 480px au plus`, vert: carte.largeur <= CARTE_LARGEUR_MAX, ...(carte.largeur <= CARTE_LARGEUR_MAX ? {} : { lu: `${Math.round(carte.largeur)}px` }) })
  if (taille === 'grand' && zone) {
    const ecart = Math.abs((carte.gauche - zone.gauche) - (zone.droite - carte.droite))
    out.push({ libelle: 'la carte est centrée dans sa zone', vert: ecart <= 2, ...(ecart <= 2 ? {} : { lu: `écart de ${Math.round(ecart)}px` }) })
  }
  out.push({ libelle: 'aucun défilement horizontal', vert: lu.debordement <= 0, ...(lu.debordement <= 0 ? {} : { lu: `${lu.debordement}px de trop` }) })
  return out
}

/**
 * Le constat de la relecture par l'API : l'apprenant en attente qui redonne son code reçoit 409 `enrolment_pending`
 * (lms_backend, StudentEnrolmentService::rejoindre) — l'adhésion EN ATTENTE existe bien côté serveur.
 */
export function constaterLaRelecture({ statut, reason }) {
  const vert = statut === 409 && reason === 'enrolment_pending'
  return { libelle: 'relu par l’API : l’adhésion attend la validation de l’école (409 enrolment_pending)', vert, ...(vert ? {} : { lu: `HTTP ${statut}, reason ${reason ?? '(aucun)'}` }) }
}

/**
 * Le résumé : une section par état, taille et thème ; un échec du parcours est ROUGE avec sa raison.
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumer(resultats, { echec = null, relecture = null } = {}) {
  const lignes = ['### Rejoindre une classe, maquette validée (#856)', '']
  let vert = resultats.length === ETATS.length * TAILLES_856.length * THEMES_856.length && !echec
  if (echec) lignes.push(`- ROUGE : ${echec}`, '')
  if (resultats.length !== ETATS.length * TAILLES_856.length * THEMES_856.length) {
    lignes.push(`- ROUGE : ${resultats.length} lectures sur ${ETATS.length * TAILLES_856.length * THEMES_856.length} attendues`, '')
  }
  for (const r of resultats) {
    lignes.push(`#### ${r.etat}, ${r.taille}, ${r.theme}`)
    for (const c of r.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle}${c.lu !== undefined ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  if (relecture) {
    if (!relecture.vert) vert = false
    lignes.push(`- ${relecture.vert ? 'VERT' : 'ROUGE'} : ${relecture.libelle}${relecture.lu !== undefined ? ` — lu : « ${relecture.lu} »` : ''}`, '')
  } else {
    vert = false
    lignes.push('- ROUGE : la relecture par l’API n’a pas eu lieu', '')
  }
  lignes.push('Captures : `captures/rejoindre-une-classe/<état>_{grand,telephone}_{sombre,clair}.png`. Verdict : ' + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

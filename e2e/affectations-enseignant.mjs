// #869 (recette du 22/12, ENS01 à ENS08, T33 à T36) — les constats du parcours « ajouter un enseignant et gérer ses
// affectations » (e2e/parcours-affectations-enseignant.mjs), purs pour être testés. L'admin de l'école LMS, sur
// /admin/enseignants : « Ajouter un enseignant » ouvre la fenêtre de création, rôle Enseignant présélectionné ; le
// compte créé propose « Affecter des matières et des classes » ; trois associations exactes (deux matières, deux
// classes), sans doublon à la revalidation ; un retrait laisse les deux autres ; le compte se compte activé à part.

export const AJOUTER = 'Ajouter un enseignant'
export const BOUTON_CREER = 'Créer le compte et envoyer l’invitation'
export const ETIQUETTE_COURRIEL = 'Adresse e-mail'
export const AFFECTER_MAINTENANT = 'Affecter des matières et des classes'
export const PLUS_TARD = 'Plus tard'
export const GERER = 'Gérer les affectations'
export const ANNONCE_TROIS = 'Affectations enregistrées : 3 associations ajoutées.'

/** Les compteurs de la page et leurs deux formes ; « — » (non mesuré) prend le pluriel. */
export const COMPTEURS = Object.freeze({
  enseignants: ['Enseignant', 'Enseignants'],
  matieres: ['Matière assignée', 'Matières assignées'],
  classes: ['Classe assignée', 'Classes assignées'],
  affectes: ['Affecté', 'Affectés'],
  'comptes-actives': ['Compte activé', 'Comptes activés'],
})

/**
 * Les compteurs mal accordés, lus `[{ cle, valeur, libelle }]` : '' quand tous le sont. Un compteur inconnu, ou une
 * page sans compteur, est un écart (jamais un vert par absence).
 */
export function ecartsDAccord(lus) {
  if (!Array.isArray(lus) || lus.length === 0) return 'aucun compteur lu'
  return lus.map(({ cle, valeur, libelle }) => {
    const formes = COMPTEURS[cle]
    if (!formes) return `compteur inconnu « ${cle} »`
    const n = Number(String(valeur ?? '').replace(/\s/g, ''))
    const attendu = Number.isInteger(n) && n <= 1 ? formes[0] : formes[1]
    return libelle === attendu ? '' : `${cle} : « ${valeur} ${libelle} », « ${attendu} » attendu`
  }).filter(Boolean).join(' ; ')
}

/**
 * Les couples (matière, classe) d'un enseignant dans la réponse de `GET /lms/enseignants?with_details=true`, triés et
 * dits « Matière en Classe » : la vérité du serveur, comparée telle quelle (un doublon s'y verrait).
 */
export function couplesDeLApi(corps, courriel) {
  const lignes = Array.isArray(corps?.data) ? corps.data : []
  const ligne = lignes.find((e) => String(e?.email ?? '').toLowerCase() === String(courriel).toLowerCase())
  if (!ligne) return null
  return (ligne.matieres ?? []).flatMap((m) => (m.classes ?? []).map((c) => `${m.nom} en ${c.nom}`)).sort()
}

/** Les trois associations de la recette (p. 21), puis les deux qui restent après le retrait (T36). */
export function couplesAttendus(prepare) {
  const { web, bdd } = prepare.matieres
  const { a, b } = prepare.classes
  return {
    trois: [`${web.libelle} en ${a.libelle}`, `${web.libelle} en ${b.libelle}`, `${bdd.libelle} en ${b.libelle}`].sort(),
    deux: [`${web.libelle} en ${a.libelle}`, `${bdd.libelle} en ${b.libelle}`].sort(),
  }
}

/**
 * Ce que l'écran doit montrer ; chaque constat lit une valeur mesurée par le parcours (`ou`).
 * - `liste` : { ajouter, memeLigne, accord, resumeUneFois, suivi, gerer } au chargement ;
 * - `fenetre` : { titre, role, courriel, phrase, bouton, annuler } après « Ajouter un enseignant » ;
 * - `cree` : { statut, invitation, affectations, choix } après la création ;
 * - `affectations` : { titre, bouton, apercu } avant la validation des trois associations ;
 * - `enregistre` : { annonce, api, resume } après la validation et le rechargement (T34) ;
 * - `revalidation` : { inactif, api } à la réouverture sans changement (aucun doublon) ;
 * - `retrait` : { bouton, api } après le retrait de Développement web en BTS 1B (T36) ;
 * - `activation` : { avant, apres, compteurAvant, compteurApres } autour de l'activation du compte (ENS07) ;
 * - `utilisateurs` : { entete, recherche } sur /admin/users (ENS02).
 */
export function constatsAffectations(attendus) {
  return [
    { libelle: '« Ajouter un enseignant » au-dessus de la liste', ou: 'liste.ajouter', attendu: true },
    { libelle: '« Ajouter un enseignant » et « Actualiser » sur une même ligne', ou: 'liste.memeLigne', attendu: true },
    { libelle: 'ENS08 : chaque compteur s’accorde à son nombre', ou: 'liste.accord', attendu: '' },
    { libelle: 'ENS08 : chaque carte dit ses affectations une seule fois', ou: 'liste.resumeUneFois', attendu: true },
    { libelle: 'ENS08 : « Gérer les affectations » sur chaque carte', ou: 'liste.gerer', attendu: true },
    { libelle: 'ENS04 : la page dit où lire les heures (« Heures des enseignants »)', ou: 'liste.suivi', contient: 'Heures des enseignants' },
    { libelle: 'ENS01 : la fenêtre « Ajouter un enseignant »', ou: 'fenetre.titre', attendu: AJOUTER },
    { libelle: 'ENS01 : le rôle Enseignant est présélectionné', ou: 'fenetre.role', attendu: 'enseignant' },
    { libelle: 'ENS02 : le champ s’appelle « Adresse e-mail »', ou: 'fenetre.courriel', attendu: true },
    { libelle: 'ENS02 : « Vous ajoutez un enseignant à <école>. »', ou: 'fenetre.phrase', contient: 'Vous ajoutez un enseignant à ' },
    { libelle: 'ENS03 : « Créer le compte et envoyer l’invitation »', ou: 'fenetre.bouton', attendu: true },
    { libelle: 'la fenêtre offre « Annuler »', ou: 'fenetre.annuler', attendu: true },
    { libelle: 'POST /users rend 201', ou: 'cree.statut', attendu: 201 },
    { libelle: 'ENS03 : l’état de l’invitation, à part', ou: 'cree.invitation', contient: 'en attente d’activation' },
    { libelle: 'ENS03 : l’état des affectations, à part', ou: 'cree.affectations', contient: 'aucune matière ni classe' },
    { libelle: 'ENS03 : « Affecter des matières et des classes » ou « Plus tard »', ou: 'cree.choix', attendu: true },
    { libelle: 'ENS06 : la fenêtre des affectations nomme l’enseignant créé', ou: 'affectations.titre', attendu: true },
    { libelle: 'ENS06 : le bouton nomme l’action, « Affecter les 2 matières »', ou: 'affectations.bouton', attendu: 'Affecter les 2 matières' },
    { libelle: 'ENS05 : les trois associations dites avant validation, aucune de plus', ou: 'affectations.apercu', attendu: attendus.trois.join(' | ') },
    { libelle: 'la validation est annoncée', ou: 'enregistre.annonce', attendu: ANNONCE_TROIS },
    { libelle: 'T34 : le serveur porte les trois associations exactes', ou: 'enregistre.api', attendu: attendus.trois.join(' | ') },
    { libelle: 'T34 : la carte rechargée dit « 2 matières · 2 classes »', ou: 'enregistre.resume', contient: '2 matières · 2 classes' },
    { libelle: 'T34 : rouverte sans changement, la fenêtre n’a rien à valider', ou: 'revalidation.inactif', attendu: 'true' },
    { libelle: 'T34 : aucun doublon après la réouverture', ou: 'revalidation.api', attendu: attendus.trois.join(' | ') },
    { libelle: 'T36 : un retrait, « Enregistrer les affectations »', ou: 'retrait.bouton', attendu: 'Enregistrer les affectations' },
    { libelle: 'T36 : les deux autres associations restent intactes', ou: 'retrait.api', attendu: attendus.deux.join(' | ') },
    { libelle: 'ENS07 : avant activation, la carte dit l’invitation en attente', ou: 'activation.avant', contient: 'Invitation en attente d’activation' },
    { libelle: 'ENS07 : après activation, la carte dit « Compte activé »', ou: 'activation.apres', contient: 'Compte activé' },
    { libelle: 'ENS07 : « Comptes activés » gagne un après l’activation', ou: 'activation.ecart', attendu: 1 },
    { libelle: 'ENS02 : la liste des utilisateurs dit « Adresse e-mail »', ou: 'utilisateurs.entete', attendu: true },
    { libelle: 'ENS02 : la recherche dit « adresse e-mail »', ou: 'utilisateurs.recherche', contient: 'adresse e-mail' },
  ].map(Object.freeze)
}

const lire = (lectures, chemin) => chemin.split('.').reduce((o, k) => (o == null ? undefined : o[k]), lectures)

/** Chaque constat, VERT si la valeur lue est l'attendue (ou contient le texte attendu). */
export function constater(constats, lectures) {
  return constats.map(({ libelle, ou, attendu, contient }) => {
    const lu = lire(lectures, ou)
    const vert = contient !== undefined ? String(lu ?? '').includes(contient) : lu === attendu
    return { libelle, attendu: contient ?? attendu, vert, ...(vert ? {} : { lu: String(lu).slice(0, 200) }) }
  })
}

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison. */
export function resumeAffectations(resultats) {
  const lignes = ['### Ajouter un enseignant et gérer ses affectations (#869)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    for (const c of r.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} (${c.attendu})${c.lu !== undefined ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/affectations-enseignant/{liste,ajout,cree,affectations,apres,active}_{grand,telephone}_{clair,sombre}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

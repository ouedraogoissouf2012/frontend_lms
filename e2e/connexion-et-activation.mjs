// #864 (recette du 22/12, C01 à C04, T55) — les constats du parcours « connexion et activation du compte »
// (e2e/parcours-connexion-et-activation.mjs), purs pour être testés. Un anonyme, à 1920 puis à 390 :
//   - la connexion : le titre (C01), le champ d'identifiant (C01), deux entrées des membres, « Activer mon compte » et
//     « Mot de passe oublié » (C02), et « Demander un espace pour mon école » à part (C03), qui s'ouvre au PREMIER clic
//     (C04) ;
//   - « Activer mon compte » : sa page, la même demande au serveur que « Mot de passe oublié » ;
//   - une invitation EXPIRÉE (jeton du jeu e2e/connexion-et-activation.php, échu) : le lien mort offre « Recevoir un
//     nouveau lien d'activation », qui mène à « Activer mon compte » ; la demande pour ce compte répond 200 ;
//   - une invitation valide : « Afficher » sur le mot de passe ET sur sa confirmation (T55), chacun le sien.

export const TITRE = 'KLASSCI – Espace de cours en ligne'
export const IDENTIFIANT = 'Identifiant ou adresse e-mail'
export const ACTIVER = 'Activer mon compte'
export const OUBLIE = 'Mot de passe oublié'
export const DEMANDE_ECOLE = 'Demander un espace pour mon école'
export const NOUVEAU_LIEN = 'Recevoir un nouveau lien d’activation'
export const RECEVOIR = 'Recevoir un lien d’activation'

/**
 * Ce que l'écran doit montrer ; chaque constat lit une valeur mesurée par le parcours (`ou`).
 * - `connexion` : { titre, identifiant, membres, ecole, phraseMelee } ;
 * - `ecole` : { chemin } après UN clic sur « Demander un espace pour mon école » ;
 * - `activer` : { chemin, titre, bouton } après « Activer mon compte » ;
 * - `expiree` : { statut, lien, chemin, demande } autour d'une invitation échue ;
 * - `afficher` : { avant, mdp, confirmation } : les types des deux champs avant, puis après chaque « Afficher ».
 */
export function constatsConnexion() {
  return [
    { libelle: 'C01 : le titre de la page de connexion', ou: 'connexion.titre', attendu: TITRE },
    { libelle: 'C01 : le champ d’identifiant', ou: 'connexion.identifiant', attendu: IDENTIFIANT },
    { libelle: 'C02 : deux entrées des membres, distinctes', ou: 'connexion.membres', attendu: `${ACTIVER} → /activer-mon-compte | ${OUBLIE} → /forgot-password` },
    { libelle: 'C02 : plus de phrase qui mêle les deux parcours', ou: 'connexion.phraseMelee', attendu: false },
    { libelle: 'C03 : la demande d’une école, à part', ou: 'connexion.ecole', attendu: `${DEMANDE_ECOLE} → /ouvrir-une-ecole` },
    { libelle: 'C04 : la demande d’une école s’ouvre au premier clic', ou: 'ecole.chemin', attendu: '/ouvrir-une-ecole' },
    { libelle: 'C02 : « Activer mon compte » ouvre sa page', ou: 'activer.chemin', attendu: '/activer-mon-compte' },
    { libelle: 'C02 : son titre', ou: 'activer.titre', attendu: ACTIVER },
    { libelle: 'C02 : son bouton', ou: 'activer.bouton', attendu: RECEVOIR },
    { libelle: 'invitation expirée : le serveur la refuse (410)', ou: 'expiree.statut', attendu: 410 },
    { libelle: `invitation expirée : « ${NOUVEAU_LIEN} »`, ou: 'expiree.lien', attendu: true },
    { libelle: 'invitation expirée : le lien mène à « Activer mon compte »', ou: 'expiree.chemin', attendu: '/activer-mon-compte' },
    { libelle: 'invitation expirée : la demande d’un nouveau lien répond 200', ou: 'expiree.demande', attendu: 200 },
    { libelle: 'T55 : les deux champs masqués au départ', ou: 'afficher.avant', attendu: 'password | password' },
    { libelle: 'T55 : « Afficher » montre le mot de passe seul', ou: 'afficher.mdp', attendu: 'text | password' },
    { libelle: 'T55 : « Afficher » montre la confirmation', ou: 'afficher.confirmation', attendu: 'text | text' },
  ].map(Object.freeze)
}

const lire = (lectures, chemin) => chemin.split('.').reduce((o, k) => (o == null ? undefined : o[k]), lectures)

/** Chaque constat, VERT si la valeur lue est l'attendue. */
export function constater(constats, lectures) {
  return constats.map(({ libelle, ou, attendu }) => {
    const lu = lire(lectures, ou)
    const vert = lu === attendu
    return { libelle, attendu, vert, ...(vert ? {} : { lu: String(lu).slice(0, 200) }) }
  })
}

/** Des liens lus (`[texte, href]`) en une ligne comparable : « texte → href | … ». */
export const enLigne = (liens) => liens.map(([texte, href]) => `${String(texte).trim()} → ${href}`).join(' | ')

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison. */
export function resumeConnexion(resultats) {
  const lignes = ['### La connexion et l’activation du compte (#864)', '']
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
  lignes.push('Captures : `captures/connexion-et-activation/{connexion,activer,expiree,afficher}_{grand,telephone}_{clair,sombre}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

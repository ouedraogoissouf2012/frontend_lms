// #870 (recette du 22/12, ENS09 à ENS12, T38) — les constats du parcours « l'onglet Matières de la fiche de classe »
// (e2e/parcours-onglet-matieres.mjs), purs pour être testés. L'admin de l'école LMS ouvre une classe SANS matière (le
// jeu e2e/onglet-matieres.php) : la liste vide le dit et offre « Ajouter des matières » ; une matière ajoutée n'est
// plus proposée ; « Changer d'enseignant » nomme l'ancien et le nouveau avant confirmation, et « Annuler » ne change
// rien ; « Retirer de cette classe » dit ses effets, retire une matière inemployée, et est refusé pour une matière
// employée (6e A, Mathématiques, qui porte des leçons) ; ni coefficient ni second fil d'Ariane.

export const AJOUTER = 'Ajouter des matières'
export const AJOUTER_UNE = 'Ajouter cette matière'
export const VIDE = 'Cette classe n’a pas encore de matière.'
export const CHANGER = 'Changer d’enseignant'
export const RETIRER = 'Retirer de cette classe'

/**
 * Ce que l'écran doit montrer ; chaque constat lit une valeur mesurée par le parcours (`ou`).
 * - `vide` : { texte, titre, bouton, filUnique } sur la classe vide ;
 * - `ajout` : { statut, offerte, titre } après l'ajout d'une matière (offerte : la matière ajoutée est-elle encore
 *   proposée ?) ;
 * - `liste` : { entetes, actions, debordePage } sur la classe qui porte la matière ;
 * - `changement` : { actuel, recap, ecritures, lignesAvant, lignesApres } autour d'un changement ANNULÉ ;
 * - `retrait` : { effets, statut, titre } après le retrait de la matière ajoutée ;
 * - `refus` : { statut, alerte, ligneRestee } pour une matière employée.
 */
export function constatsOnglet() {
  return [
    { libelle: 'ENS09 : la classe vide le dit', ou: 'vide.texte', contient: VIDE },
    { libelle: 'ENS11 : « Matières (0) », le compte à côté du titre', ou: 'vide.titre', attendu: 'Matières (0)' },
    { libelle: 'ENS09 : « Ajouter des matières » à côté du titre', ou: 'vide.bouton', attendu: true },
    { libelle: 'ENS12 : un seul fil d’Ariane, en français', ou: 'vide.filUnique', attendu: true },
    { libelle: 'l’ajout répond 201', ou: 'ajout.statut', attendu: 201 },
    { libelle: 'ENS10 : la matière ajoutée n’est plus proposée', ou: 'ajout.offerte', attendu: false },
    { libelle: 'ENS11 : « Matières (1) » après l’ajout', ou: 'ajout.titre', attendu: 'Matières (1)' },
    { libelle: 'ENS12 : Matière, Enseignant, Actions — ni code ni coefficient', ou: 'liste.entetes', attendu: 'Matière | Enseignant | Actions' },
    { libelle: 'ENS11 : les actions sur la ligne', ou: 'liste.actions', attendu: true },
    { libelle: 'la page ne défile pas à l’horizontale (le tableau défile dans son cadre)', ou: 'liste.debordePage', attendu: false },
    { libelle: 'ENS10 : la fenêtre dit l’enseignant actuel', ou: 'changement.actuel', contient: 'Enseignant actuel : ' },
    { libelle: 'ENS10 : l’ancien et le nouveau nom avant confirmation', ou: 'changement.recap', attendu: true },
    { libelle: 'ENS10 : « Annuler » n’écrit rien', ou: 'changement.ecritures', attendu: 0 },
    { libelle: 'T38 : « Annuler » garde les lignes', ou: 'changement.lignesGardees', attendu: true },
    { libelle: 'ENS11 : les effets du retrait, avant validation', ou: 'retrait.effets', contient: 'Aucune séance ni aucune note n’est effacée' },
    { libelle: 'ENS11 : le retrait d’une matière inemployée répond 200', ou: 'retrait.statut', attendu: 200 },
    { libelle: 'ENS11 : après le retrait, « Matières (0) »', ou: 'retrait.titre', attendu: 'Matières (0)' },
    { libelle: 'ENS11 : une matière employée : retrait refusé (409)', ou: 'refus.statut', attendu: 409 },
    { libelle: 'ENS11 : le refus est dit dans la fenêtre', ou: 'refus.alerte', contient: 'ne peut pas en être retirée' },
    { libelle: 'ENS11 : la matière employée reste au programme', ou: 'refus.ligneRestee', attendu: true },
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

/**
 * Le fil d'Ariane est unique : rien de tel dans l'en-tête de la fiche, et celui de la barre du haut commence par
 * « Accueil » quand il est affiché (au téléphone, la barre n'en montre aucun : zéro fil n'est pas deux fils).
 */
export const filUnique = ({ barre, barreVisible = true, entete }) => !/Dashboard|Gestion de la Classe/.test(String(entete ?? ''))
  && (!barreVisible || /^Accueil\b/.test(String(barre ?? '').trim()))

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison. */
export function resumeOnglet(resultats) {
  const lignes = ['### L’onglet Matières de la fiche de classe (#870)', '']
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
  lignes.push('Captures : `captures/onglet-matieres/{vide,ajout,liste,changement,retrait,refus}_{grand,telephone}_{clair,sombre}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

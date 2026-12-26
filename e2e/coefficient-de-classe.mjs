// #944 (conséquence de #870) — les constats du parcours « le coefficient dans cette classe »
// (e2e/parcours-coefficient-de-classe.mjs), purs pour être testés. L'admin de l'école LMS ouvre SA classe du jeu
// (e2e/coefficient-de-classe.php, une par taille) : deux matières de coefficient 1, aucun coefficient de classe, un
// apprenant noté 16 dans la première et 8 dans la seconde. Le bilan dit 12 ; « Coefficient dans cette classe » sur la
// seconde dit le coefficient hérité de la matière, pose 3 (PATCH 200, `coefficient` seul), le relit ; le bilan dit
// alors 10, soit (16 × 1 + 8 × 3) / 4 : la règle du serveur (lms_backend#1676), aucune règle nouvelle.

export const ACTION = 'Coefficient dans cette classe'
export const ENREGISTRER = 'Enregistrer le coefficient'
export const MATIERE_PONDEREE = 'Anglais E2E 944'
export const COEFFICIENT = 3
export const MOYENNE_AVANT = 12
export const MOYENNE_APRES = 10

/**
 * Ce que l'écran doit montrer ; chaque constat lit une valeur mesurée par le parcours (`ou`).
 * - `avant` : { moyenne, entete } dans l'onglet Résultats, avant toute écriture ;
 * - `liste` : { action, entetes } sur l'onglet Matières ;
 * - `fenetre` : { applique, champ } à l'ouverture de la fenêtre ;
 * - `pose` : { recap, statut, corps, annonce } autour de l'enregistrement ;
 * - `relu` : { applique, champ } à la réouverture de la fenêtre, page relue ;
 * - `apres` : { moyenne, entete } dans l'onglet Résultats, après l'écriture.
 */
export function constatsCoefficient() {
  return [
    { libelle: 'le bilan avant : 12 de moyenne générale', ou: 'avant.moyenne', attendu: MOYENNE_AVANT },
    { libelle: 'le bilan avant : la matière pèse 1', ou: 'avant.entete', contient: `${MATIERE_PONDEREE} (coef. 1)` },
    { libelle: `« ${ACTION} » sur la ligne`, ou: 'liste.action', attendu: true },
    { libelle: 'ENS12 : toujours ni code ni coefficient dans la liste', ou: 'liste.entetes', attendu: 'Matière | Enseignant | Actions' },
    { libelle: 'la fenêtre dit la valeur HÉRITÉE de la matière', ou: 'fenetre.applique', attendu: 'Coefficient appliqué : 1, celui de la matière' },
    { libelle: 'aucun coefficient de classe : le champ est vide', ou: 'fenetre.champ', attendu: '' },
    { libelle: 'la phrase avant l’enregistrement', ou: 'pose.recap', attendu: `« ${MATIERE_PONDEREE} » comptera pour ${COEFFICIENT} dans cette classe, au lieu de 1 (celui de la matière).` },
    { libelle: 'l’enregistrement répond 200', ou: 'pose.statut', attendu: 200 },
    { libelle: 'le corps porte le coefficient SEUL (l’enseignant ne change pas)', ou: 'pose.corps', attendu: JSON.stringify({ coefficient: COEFFICIENT }) },
    { libelle: 'l’annonce le dit', ou: 'pose.annonce', attendu: `« ${MATIERE_PONDEREE} » : coefficient ${COEFFICIENT} dans cette classe.` },
    { libelle: 'relu, page rechargée : le coefficient de la classe', ou: 'relu.applique', attendu: `Coefficient appliqué : ${COEFFICIENT}, propre à cette classe` },
    { libelle: 'relu, page rechargée : le champ part de lui', ou: 'relu.champ', attendu: String(COEFFICIENT) },
    { libelle: `le bilan après : ${MOYENNE_APRES} de moyenne générale`, ou: 'apres.moyenne', attendu: MOYENNE_APRES },
    { libelle: `le bilan après : la matière pèse ${COEFFICIENT}`, ou: 'apres.entete', contient: `${MATIERE_PONDEREE} (coef. ${COEFFICIENT})` },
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

/** Une moyenne affichée (« 12/20 », « 10.5/20 », « — ») en nombre ; `null` sans nombre lisible. */
export function moyenneLue(texte) {
  const n = Number.parseFloat(String(texte ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison. */
export function resumeCoefficient(resultats) {
  const lignes = ['### Le coefficient dans cette classe (#944)', '']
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
  lignes.push('Captures : `captures/coefficient-de-classe/{avant,fenetre,pose,relu,apres}_{grand,telephone}_{clair,sombre}.png`. Verdict : '
    + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

// #859 (découverte du test 2) — les constats du parcours « fenêtre Rejoindre le cours »
// (e2e/parcours-fenetre-rejoindre.mjs), purs pour être testés (tests/unit/e2eFenetreRejoindre859.test.js).
//
// Le parcours lit le texte RENDU de la fenêtre (`innerText`) pour l'enseignant puis pour l'apprenant ; ce module dit
// seulement ce qui doit y paraître, et ce qui ne doit plus y paraître. Les phrases attendues sont recopiées ici à dessein :
// l'oracle ne lit pas les constantes du produit qu'il mesure.

/** Les noms et le coût des modes, en français correct (accents, élision, espace insécable avant « % »). */
export const MODES_ATTENDUS = Object.freeze([
  'Audio seul',
  'Aucune vidéo reçue ni envoyée. Le moins coûteux, et le plus sûr en cas de coupure.',
  'Économie de données',
  "Un seul flux vidéo reçu, celui de la personne qui parle ou de l'écran partagé.",
  'Vidéo complète',
  'Votre caméra est active et vous recevez plusieurs flux.',
  "d'une enveloppe de 2 Go",
])

/** Ce que l'enseignant lit, et lui seul (F2, F3, F4 à F7 de l'ARRÊT 1 ; #897 : Diffusion et Réutilisation). */
export const ENSEIGNANT_ATTENDU = Object.freeze([
  "Vous seul pouvez lancer l'enregistrement de vos séances",
  "Si vous cochez cette case, vous pourrez lancer l'enregistrement de vos séances.",
  'la revoyez toujours, sans la télécharger',
  'Les apprenants de la classe ne la revoient que si vous avez accordé la Diffusion',
  'Si vous cochez cette case, les apprenants de la classe revoient vos enregistrements.',
  'Sans elle, seuls les apprenants inscrits le jour du cours le revoient.',
  "365 jours après la fin de l'enregistrement",
  "jusqu'à ce que vous le retiriez dans Paramètres",
])

/** Ce que l'apprenant lit, et lui seul (#897 : l'apprenant entendu). */
export const APPRENANT_ATTENDU = Object.freeze([
  "Seul l'enseignant de la séance peut lancer un enregistrement.",
  'peuvent la revoir, sans la télécharger',
  "Les apprenants de la classe ne la revoient que si l'enseignant a accordé la Diffusion",
  "l'enseignant peut vous donner la parole pendant un enregistrement",
  'Si vous avez parlé pendant un enregistrement, retirer cette case le masque aussitôt',
  "365 jours après la fin de l'enregistrement",
  "jusqu'à ce que vous le retiriez dans Paramètres",
])

/** Les phrases sans fondement côté serveur, et les fautes : nulle part, pour personne. */
export const JAMAIS = Object.freeze([
  'micros', 'vignettes', 'pas capté', 'cette séance', 'cet enregistrement',
  'Video complete', 'Economie de donnees', 'camera', 'd une', 'l ecran',
])

/** Le bloc de l'autre rôle, qui ne doit pas paraître. */
const PROPRE_A_L_ENSEIGNANT = Object.freeze(['Vous seul pouvez', 'Si vous cochez cette case, vous pourrez lancer'])
const PROPRE_A_L_APPRENANT = Object.freeze(["Seul l'enseignant de la séance", 'Si vous avez parlé'])

const normaliser = (texte) => String(texte ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim()

/**
 * Un constat sur un texte lu : VERT si toutes les phrases attendues y sont ET qu'aucune phrase interdite n'y est.
 * Un texte vide n'est jamais vert (la fenêtre n'a pas été lue).
 * Les espaces insécables comptent comme des espaces : on lit des mots, pas la typographie (vérifiée en unitaire).
 */
export function lireLeTexte(texte, attendues, interdites) {
  const t = normaliser(texte)
  if (!t) return { vert: false, manque: ['(fenêtre non lue)'], present: [] }
  const manque = attendues.filter((p) => !t.includes(normaliser(p)))
  const present = interdites.filter((p) => t.includes(normaliser(p)))
  return { vert: manque.length === 0 && present.length === 0, manque, present }
}

/**
 * Les constats d'une taille, à partir des textes lus (`enseignant`, `apprenant` : `innerText` de `.mode-choix__carte`).
 * @param {{ enseignant?: string, apprenant?: string }} lectures
 */
export function constater(lectures) {
  const def = [
    { libelle: 'enseignant : les modes en français correct', ou: 'enseignant', attendues: MODES_ATTENDUS, interdites: JAMAIS },
    {
      libelle: 'enseignant : son bloc de consentement, sans celui de l’apprenant',
      ou: 'enseignant', attendues: ENSEIGNANT_ATTENDU, interdites: [...JAMAIS, ...PROPRE_A_L_APPRENANT],
    },
    { libelle: 'apprenant : les modes en français correct', ou: 'apprenant', attendues: MODES_ATTENDUS, interdites: JAMAIS },
    {
      libelle: 'apprenant : son bloc de consentement, sans celui de l’enseignant',
      ou: 'apprenant', attendues: APPRENANT_ATTENDU, interdites: [...JAMAIS, ...PROPRE_A_L_ENSEIGNANT],
    },
  ]
  return def.map(({ libelle, ou, attendues, interdites }) => {
    const { vert, manque, present } = lireLeTexte(lectures[ou], attendues, interdites)
    return { libelle, vert, ...(vert ? {} : { manque, present }) }
  })
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison ; aucun constat vert sans lecture.
 * @param {{ taille: string, echec: ?string, constats: { libelle: string, vert: boolean, manque?: string[], present?: string[] }[] }[]} resultats
 */
export function resumeFenetreRejoindre(resultats) {
  const lignes = ['### Fenêtre « Rejoindre le cours » : textes et consentement par rôle (#859)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    if (r.constats.length === 0) vert = false
    for (const c of r.constats) {
      if (!c.vert) vert = false
      const detail = c.vert ? '' : ` — manque : ${JSON.stringify(c.manque)} ; présent à tort : ${JSON.stringify(c.present)}`
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle}${detail}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/fenetre-rejoindre/{enseignant,apprenant}-{haut,consentement}_{grand,telephone}_'
    + '{clair,sombre}.png`. Verdict : ' + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

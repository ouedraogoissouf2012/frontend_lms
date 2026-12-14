// #794 — les constats du parcours « après la création, la suite s'enchaîne » (e2e/parcours-suite-creation.mjs), purs
// pour être testés.
//
// Le parcours joue l'enseignant 2 (ens2, Maths en classe 2), seul sur ses créneaux : aucune autre étape de l'E2E ne
// crée de séance pour lui. Ses séances sont créées par l'interface, dans des créneaux À VENIR, sans conflit.

/** Un identifiant technique de salle (`lms_` suivi d'un condensé), tel que la carte l'affichait. */
export const IDENTIFIANT_DE_SALLE = /lms_[0-9a-f]{16,}/
export const VISIO_PRETE = 'Visio prête'
export const DEMARRER = 'Démarrer la visio'
export const PLUS_TARD = 'La visio pourra démarrer à partir de'
export const REPERE = 'carte mise en évidence'

/** Le statut de la suite nomme la séance créée. */
export const annonce = (titre) => `Séance « ${titre} » créée pour le`

/**
 * Ce que l'écran doit montrer (`ou` : quelle lecture ; `absent` : le texte ne doit PAS paraître ; `motif` : une
 * expression au lieu d'un texte).
 * - `suitePlusTard` : la fenêtre après « Créer la séance », séance dans 3 h ou plus ;
 * - `liste` : la liste après « Terminer » ; `repere` : la lecture de la carte de la séance créée ;
 * - `suiteDemarrable` : la fenêtre après « Créer la séance », séance dans 10 min (grand écran seulement) ;
 * - `demarrage` : les appels de « Démarrer la visio », et la visio relue au serveur.
 */
export function constatsSuite(titrePlusTard, titreDemarrable = null) {
  const constats = [
    { libelle: 'après « Créer la séance », la fenêtre reste et nomme la séance', ou: 'suitePlusTard', attendu: annonce(titrePlusTard) },
    { libelle: '« Activer la visio maintenant » est cochée', ou: 'suitePlusTard', attendu: 'case cochée' },
    { libelle: 'trop tôt : la phrase dit à partir de quelle heure', ou: 'suitePlusTard', attendu: PLUS_TARD },
    { libelle: 'trop tôt : aucun « Démarrer la visio »', ou: 'suitePlusTard', attendu: DEMARRER, absent: true },
    { libelle: '« Terminer » : la carte de la séance est mise en évidence', ou: 'repere', attendu: REPERE },
    { libelle: '« Terminer » : la visio activée se dit « Visio prête »', ou: 'repere', attendu: VISIO_PRETE },
    { libelle: 'aucun identifiant technique de salle dans la liste', ou: 'liste', motif: IDENTIFIANT_DE_SALLE, absent: true },
  ]
  if (titreDemarrable) {
    constats.push(
      { libelle: 'dans la fenêtre : « Démarrer la visio » est offert', ou: 'suiteDemarrable', attendu: DEMARRER },
      { libelle: '« Démarrer la visio » : activée, démarrée, entrée, en un clic', ou: 'demarrage', attendu: 'activate 200, start 200, join 200, visio relue active' },
    )
  }
  return constats.map(Object.freeze)
}

/**
 * Chaque constat, VERT si son texte (ou son motif) paraît dans sa lecture ; pour `absent`, s'il n'y paraît pas.
 * @returns {{ libelle: string, attendu: string, vert: boolean, lu?: string }[]}
 */
export function constater(constats, lectures) {
  return constats.map(({ libelle, ou, attendu, motif, absent }) => {
    const lu = String(lectures[ou] ?? '')
    const parait = motif ? motif.test(lu) : lu.includes(attendu)
    const vert = absent ? !parait : parait
    const dit = motif ? `motif ${motif}` : attendu
    return { libelle, attendu: absent ? `sans « ${dit} »` : dit, vert, ...(vert ? {} : { lu: lu.slice(0, 160) }) }
  })
}

/**
 * La lecture des appels de « Démarrer la visio » : chacun avec son statut HTTP, puis la visio relue au serveur.
 * @param {{ activate: ?number, start: ?number, join: ?number }} statuts
 * @param {?string} statutRelu `visio.status` de GET /lms/seances/{id}/details
 */
export function lectureDuDemarrage(statuts, statutRelu) {
  const appel = (nom) => `${nom} ${statuts[nom] ?? 'absent'}`
  return `${appel('activate')}, ${appel('start')}, ${appel('join')}, visio relue ${statutRelu ?? 'illisible'}`
}

/**
 * « YYYY-MM-DDTHH:mm » à `minutes` de maintenant, dans le fuseau donné par `decalage` (celui du NAVIGATEUR, en
 * minutes, `Date#getTimezoneOffset`). Pur : l'heure de référence est passée.
 */
export function saisieDans(maintenant, minutes, decalage) {
  const d = new Date(maintenant.getTime() + minutes * 60000 - decalage * 60000)
  return d.toISOString().slice(0, 16)
}

/**
 * Le résumé : une section par taille, un échec du parcours est ROUGE avec sa raison.
 * @param {{ taille: string, echec: ?string, constats: { libelle: string, attendu: string, vert: boolean }[] }[]} resultats
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumeSuite(resultats) {
  const lignes = ['### Après la création, la suite s’enchaîne (#794)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    for (const c of r.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} (${c.attendu})${c.lu ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/suite/{suite-plus-tard,liste-en-evidence}_{grand,telephone}_{clair,sombre}.png`, '
    + '`captures/suite/suite-demarrable_grand_{clair,sombre}.png`. Verdict : ' + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

// #880 — les constats du parcours « Rejoindre une classe : inscription déjà en attente » (e2e/parcours-motifs-
// rejoindre.mjs), purs pour être testés (tests/unit/e2eMotifsRejoindre880.test.js).
//
// L'apprenant redonne, PAR L'ÉCRAN, le code d'une classe où son inscription attend déjà la validation de l'école. Le
// VRAI serveur E2E répond 409 `enrolment_pending` (StudentEnrolmentService::rejoindre). L'écran doit dire la vraie
// raison sous le champ, sans accuser le champ (le code est bon), et sans carte d'issue.
//
// Le texte est RECOPIÉ du front (src/constants/errorMessages.js, `inscriptionEnAttente`) : l'outil est copié seul en CI.

export const EN_ATTENTE = 'Votre inscription attend la validation de votre établissement.'
/** Le texte générique du 409, que l'écran montrait faute de motif au catalogue. */
export const GENERIQUE_DU_CONFLIT = "Cette action n'est plus possible dans l'état actuel."

export const TAILLES_880 = Object.freeze([
  Object.freeze({ nom: 'grand', width: 1920, height: 1080 }),
  Object.freeze({ nom: 'telephone', width: 390, height: 844 }),
])
export const THEMES_880 = Object.freeze([Object.freeze({ nom: 'clair', sombre: false }), Object.freeze({ nom: 'sombre', sombre: true })])

const net = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()

/**
 * Le constat de la réponse du serveur à l'envoi fait par l'écran : 409 `enrolment_pending`. Sans elle, le reste ne
 * prouverait rien (le serveur n'aurait pas produit le cas mesuré).
 * @param {{ statut: ?number, reason: ?string }} reponse
 */
export function constaterLaReponse({ statut, reason }) {
  const vert = statut === 409 && reason === 'enrolment_pending'
  return { libelle: 'le serveur répond 409 enrolment_pending au code redonné par l’écran', vert, lu: `HTTP ${statut ?? 'absent'}, reason ${reason ?? 'absent'}` }
}

/**
 * Les constats de l'écran, à une taille et un thème : la raison sous le champ, le champ non accusé, aucune issue.
 * @param {{ alerte: string, champInvalide: ?string, statut: string }} lu
 */
export function constater(lu) {
  const alerte = net(lu.alerte)
  return [
    { libelle: `sous le champ : « ${EN_ATTENTE} »`, vert: alerte === EN_ATTENTE, lu: alerte || '(vide)' },
    { libelle: 'jamais le texte générique du conflit', vert: alerte !== '' && !alerte.includes(GENERIQUE_DU_CONFLIT), lu: alerte || '(vide)' },
    { libelle: 'le champ n’est pas marqué invalide (aria-invalid="false")', vert: lu.champInvalide === 'false', lu: String(lu.champInvalide) },
    { libelle: 'aucune carte d’issue', vert: net(lu.statut) === '', lu: net(lu.statut) || '(vide)' },
  ]
}

/**
 * Le résumé : la réponse du serveur, puis chaque taille et thème. ROUGE sur un échec du parcours, une lecture manquante
 * ou un constat rouge.
 * @param {{ taille: string, theme: string, constats: { libelle: string, vert: boolean, lu?: string }[] }[]} lectures
 * @param {{ echec: ?string, reponse: ?{ libelle: string, vert: boolean, lu: string } }} contexte
 */
export function resumer(lectures, { echec, reponse }) {
  const lignes = ['### Rejoindre une classe : inscription déjà en attente (#880)', '']
  let vert = !echec && Boolean(reponse?.vert) && lectures.length === TAILLES_880.length * THEMES_880.length
  if (echec) lignes.push(`- ROUGE : ${echec}`)
  lignes.push(reponse ? `- ${reponse.vert ? 'VERT' : 'ROUGE'} : ${reponse.libelle} — lu : ${reponse.lu}` : '- ROUGE : réponse du serveur non lue')
  for (const l of lectures) {
    lignes.push('', `#### ${l.taille}, ${l.theme}`)
    for (const c of l.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle}${c.vert ? '' : ` — lu : « ${c.lu} »`}`)
    }
  }
  lignes.push('', 'Captures : `captures/motifs-rejoindre/en-attente-redonne_{grand,telephone}_{clair,sombre}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

// front#956 (lms_backend#1913, recette T56, décision du user du 01/01/2027) : les parties PURES du parcours
// « Rester connecté ». Chaque contrôle rend `null` (VERT) ou le défaut lu (ROUGE) : un contrôle qui ne sait pas rougir
// ne prouve rien.
//
// Ce qui est lu, dans le MÊME contexte de navigateur (les onglets d'un même appareil) :
// - `nouvelOngletSurLogin` : un nouvel onglet ouvert sur une page protégée retombe sur /login ;
// - `jetonLocal`, `marque` : ce que localStorage garde (`token`, `rester_connecte`) ;
// - `jetonSession` : ce que sessionStorage garde (`token`) dans l'onglet lu.

/** Sans la case (le défaut) : un nouvel onglet n'est pas connecté, et rien n'est gardé sur l'appareil. */
export function controlerSansLaCase({ nouvelOngletSurLogin, jetonLocal, marque }) {
  const defauts = []
  if (nouvelOngletSurLogin !== true) defauts.push('un nouvel onglet est connecté sans la case')
  if (jetonLocal) defauts.push('un jeton est gardé dans localStorage sans la case')
  if (marque) defauts.push(`la marque « rester_connecte » vaut « ${marque} » sans la case`)
  return defauts.length ? defauts.join(' ; ') : null
}

/** Case cochée : un nouvel onglet est connecté, la session est gardée et marquée sur l'appareil. */
export function controlerAvecLaCase({ nouvelOngletSurLogin, jetonLocal, marque }) {
  const defauts = []
  if (nouvelOngletSurLogin !== false) defauts.push('un nouvel onglet retombe sur la connexion malgré la case')
  if (!jetonLocal) defauts.push('aucun jeton gardé dans localStorage')
  if (marque !== '1') defauts.push(`la marque « rester_connecte » vaut « ${marque ?? 'rien'} »`)
  return defauts.length ? defauts.join(' ; ') : null
}

/** Après la déconnexion : plus aucun onglet connecté, rien de gardé nulle part. */
export function controlerApresDeconnexion({ nouvelOngletSurLogin, jetonLocal, marque, jetonSession }) {
  const defauts = []
  if (nouvelOngletSurLogin !== true) defauts.push('un nouvel onglet est encore connecté après la déconnexion')
  if (jetonLocal) defauts.push('un jeton reste dans localStorage')
  if (marque) defauts.push('la marque « rester_connecte » reste')
  if (jetonSession) defauts.push('un jeton reste dans sessionStorage')
  return defauts.length ? defauts.join(' ; ') : null
}

/** Le résumé du parcours, lu dans le résumé du run E2E. */
export function resumeMarkdown(controles) {
  const lignes = controles.map((c) => `- ${c.verdict} : ${c.controle}${c.defaut ? ` — lu : « ${c.defaut} »` : ''}`)
  const rouge = controles.some((c) => c.verdict === 'ROUGE')
  return [
    '### Rester connecté (#956, lms_backend#1913 T56)',
    '',
    ...lignes,
    '',
    `Verdict : ${rouge || !controles.length ? 'ROUGE' : 'VERT'}.`,
    '',
  ].join('\n')
}

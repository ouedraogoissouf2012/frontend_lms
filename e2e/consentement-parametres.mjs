// #899 — les constats du parcours « la gestion retire son consentement visio dans ses Paramètres »
// (e2e/parcours-consentement-parametres.mjs), purs pour être testés (tests/unit/e2eConsentementParametres899.test.js).
//
// Le jeu dépose, pour le coordinateur et l'admin, un consentement aux trois finalités. Chacun ouvre ses Paramètres :
// la section « Consentement visio » y est, avec le cadre de ses voisines, et dit ce que le SERVEUR sait ; « Retirer »
// (au grand écran) puis « Tout retirer » (au téléphone) changent la ligne du serveur, relue dans la RÉPONSE même de
// GET /visio/consent après rechargement. Le coordinateur, qui entre en visio, lit dans la fenêtre « Rejoindre le cours »
// qu'il retire son choix dans Paramètres. Le supradmin, sans établissement, n'a pas la section.
// Les textes sont RECOPIÉS du produit (VisioConsentSettings.vue, constants/visioConsent.js) : l'outil est copié seul.

export const TITRE = 'Consentement visio'
export const TOUT_RETIRER = 'Tout retirer'
export const VERS_PARAMETRES = "jusqu'à ce que vous le retiriez dans Paramètres"
export const ICI = "jusqu'à ce que vous le modifiiez ici"
/** Les finalités, dans l'ordre de l'écran : clé du serveur → libellé affiché. */
export const FINALITES = Object.freeze([
  Object.freeze({ cle: 'captation', libelle: 'Captation' }),
  Object.freeze({ cle: 'diffusion', libelle: 'Diffusion au groupe' }),
  Object.freeze({ cle: 'reutilisation', libelle: 'Réutilisation' }),
])

/** Ce que le serveur doit dire après chaque geste (le jeu accorde les trois finalités). */
export const ATTENDU = Object.freeze({
  depart: Object.freeze({ captation: true, diffusion: true, reutilisation: true }),
  retirer: Object.freeze({ captation: false, diffusion: true, reutilisation: true }),
  toutRetirer: Object.freeze({ captation: false, diffusion: false, reutilisation: false }),
})

// `\s` couvre l'espace insécable : on lit des mots, pas la typographie.
const net = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()
const etat = (accorde) => (accorde ? 'accepté' : 'refusé')

/** La ligne que l'écran doit montrer pour une finalité, selon le serveur : « Captation — accepté ». */
export const ligneAttendue = (libelle, accorde) => `${libelle} — ${etat(accorde)}`

/** L'état lu du serveur, sous la forme `captation: oui, …` (lisible dans le résumé). */
const dire = (donnees) => (donnees
  ? FINALITES.map(({ cle }) => `${cle}: ${donnees[cle] === true ? 'oui' : donnees[cle] === false ? 'non' : '?'}`).join(', ')
  : '(aucune réponse du serveur)')

const memeEtat = (donnees, attendu) => Boolean(donnees) && FINALITES.every(({ cle }) => donnees[cle] === attendu[cle])

/**
 * Le serveur et l'écran après un geste : le serveur a l'état attendu, et chaque ligne de l'écran le dit.
 * @param {string} geste
 * @param {{ serveur: ?Record<string, boolean>, lignes: string[] }} lu
 * @param {Record<string, boolean>} attendu
 */
export function constaterUnGeste(geste, { serveur, lignes }, attendu) {
  const texte = (lignes ?? []).map(net)
  const manquantes = FINALITES.map(({ cle, libelle }) => ligneAttendue(libelle, attendu[cle]))
    .filter((l) => !texte.some((t) => t.startsWith(l)))
  return [
    { libelle: `${geste} : le serveur dit ${dire(attendu)}`, vert: memeEtat(serveur, attendu), lu: dire(serveur) },
    {
      libelle: `${geste} : l'écran dit ce que sait le serveur`,
      vert: texte.length === FINALITES.length && manquantes.length === 0,
      lu: texte.length ? `${texte.join(' | ')}${manquantes.length ? ` ; manque : ${manquantes.join(' | ')}` : ''}` : '(aucune ligne)',
    },
  ]
}

/**
 * Le cadre de la section, comparé à celui d'une voisine (« Sécurité ») : même fond, même rayon, même marge intérieure,
 * même titre. Une section posée sans cadre (fond transparent, titre du navigateur) n'est pas verte.
 * @param {?{ fond: string, rayon: string, marge: string, titre: string }} section
 * @param {?{ fond: string, rayon: string, marge: string, titre: string }} voisine
 */
export function constaterLeCadre(section, voisine) {
  const vert = Boolean(section && voisine) && ['fond', 'rayon', 'marge', 'titre'].every((k) => section[k] === voisine[k])
    && section.fond !== 'rgba(0, 0, 0, 0)'
  const lu = section && voisine
    ? `section ${JSON.stringify(section)} ; voisine ${JSON.stringify(voisine)}`
    : '(section ou voisine absente)'
  return { libelle: 'la section a le cadre de ses voisines (fond, rayon, marge, titre)', vert, lu }
}

/**
 * Les constats d'un rôle de la gestion à une taille.
 * @param {{ section: boolean, cadre: { section: ?object, voisine: ?object }, gestes: { geste: string, lu: object,
 *   attendu: Record<string, boolean> }[], fenetre?: ?string }} lu
 */
export function constaterLaGestion({ section, cadre, gestes, fenetre }) {
  const constats = []
  if (fenetre !== undefined) constats.push(constaterLaFenetre(fenetre))
  constats.push({ libelle: `la section « ${TITRE} » est dans les Paramètres`, vert: section === true, lu: section ? 'présente' : 'absente' })
  if (!section) return constats
  constats.push(constaterLeCadre(cadre?.section, cadre?.voisine))
  for (const { geste, lu, attendu } of gestes ?? []) constats.push(...constaterUnGeste(geste, lu, attendu))
  return constats
}

/** Le bloc de consentement de la fenêtre « Rejoindre le cours » : la portée renvoie aux Paramètres, plus « ici ». */
export function constaterLaFenetre(texte) {
  const t = net(texte)
  const lu = !t ? '(fenêtre non lue)'
    : t.includes(net(VERS_PARAMETRES)) ? 'Paramètres' : t.includes(net(ICI)) ? 'ici' : '(ni l’un ni l’autre)'
  return {
    libelle: 'la fenêtre « Rejoindre le cours » renvoie aux Paramètres',
    vert: t.includes(net(VERS_PARAMETRES)) && !t.includes(net(ICI)),
    lu,
  }
}

/**
 * Le supradmin : pas de section, et le consentement n'est ni lu ni déposé (il n'a aucun établissement : le serveur
 * refuserait son dépôt en 422).
 * @param {{ pageLue: boolean, section: boolean, appels: string[] }} lu
 */
export function constaterLeSupradmin({ section, pageLue, appels }) {
  return [
    { libelle: 'les Paramètres du supradmin sont lus', vert: pageLue === true, lu: pageLue ? 'lus' : 'non lus' },
    { libelle: `pas de section « ${TITRE} » pour le supradmin`, vert: pageLue === true && section === false, lu: section ? 'présente' : 'absente' },
    {
      libelle: 'aucun appel à /visio/consent pour le supradmin',
      vert: Array.isArray(appels) && appels.length === 0,
      lu: Array.isArray(appels) ? (appels.length ? appels.join(' | ') : 'aucun') : '(non relevé)',
    },
  ]
}

/**
 * Le résumé : une section par rôle et taille ; un échec du parcours est ROUGE ; aucun constat vert sans lecture.
 * @param {{ qui: string, echec: ?string, constats: { libelle: string, vert: boolean, lu: string }[] }[]} resultats
 */
export function resumer(resultats) {
  const lignes = ['### Le consentement visio se retire dans les Paramètres de la gestion (#899)', '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.qui}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    if (r.constats.length === 0) vert = false
    for (const c of r.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} — lu : ${c.lu}`)
    }
    lignes.push('')
  }
  lignes.push('Captures : `captures/consentement-parametres/{coordinateur,admin,supradmin}-*_{grand,telephone}_{clair,sombre}.png`. '
    + `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

// #843 — les pages d'accès à carte (connexion, mot de passe oublié, activation ; ouvrir une école l'a quittée, #847) au
// rendu : les parties PURES du parcours (testées dans tests/unit/e2ePagesAcces843.test.js). Le parcours lui-même est
// parcours-pages-acces.mjs.
//
// Décision du user (14/12, remarque 1 du test 2) : « ramène-moi mon ancienne interface ». L'interface d'avant #801 :
// une carte blanche centrée sur un dégradé primary-500→700, lisible dans les deux thèmes. #801 l'avait remplacée par le
// gabarit FormPage (variante publique), dont le fond suit le thème : les libellés en gris fixe y devenaient illisibles
// en sombre (capture du user sur /ouvrir-une-ecole).
import { contraste, lireCouleur } from './parcours-boutons-primaires.mjs'

/**
 * Les pages mesurées. #847 (décision du user, 14/12) : /ouvrir-une-ecole quitte la carte pour la maquette « Proposition 2 »,
 * mesurée par parcours-ouvrir-une-ecole.mjs. `formulaire` : la carte doit contenir le formulaire. L'activation est ouverte sur un jeton
 * INVALIDE : un vrai jeton est à usage unique (consommé par le montage du jeu) ; la carte y montre le lien mort, sans
 * formulaire — sa mise en page et le contraste de ses textes restent mesurés.
 */
export const PAGES_ACCES = Object.freeze([
  // #864 (C01) : le titre « KLASSCI – Espace de cours en ligne » ; (C02) « Activer mon compte », la page « Mot de passe
  // oublié » dans son parcours d'activation, mesurée comme elle.
  Object.freeze({ id: 'connexion', chemin: '/login', titre: 'KLASSCI – Espace de cours en ligne', formulaire: true }),
  Object.freeze({ id: 'mot-de-passe-oublie', chemin: '/forgot-password', titre: 'Mot de passe oublié', formulaire: true }),
  Object.freeze({ id: 'activer-mon-compte', chemin: '/activer-mon-compte', titre: 'Activer mon compte', formulaire: true }),
  Object.freeze({ id: 'activation', chemin: '/activation/jeton-e2e-843-invalide', titre: 'Choisir un mot de passe', formulaire: false }),
])

/** Les deux thèmes, posés comme chez le user : la préférence du système (prefers-color-scheme), lue au démarrage. */
export const SCHEMAS = Object.freeze([
  Object.freeze({ nom: 'clair', colorScheme: 'light' }),
  Object.freeze({ nom: 'sombre', colorScheme: 'dark' }),
])

/** Seuil WCAG AA d'un texte courant. */
export const CONTRASTE_TEXTE_MIN = 4.5

/** La largeur de la carte d'avant : `max-w-md` (28rem), à l'arrondi près. */
export const CARTE_LARGEUR_MAX = 449

export const BLANC = 'rgb(255, 255, 255)'

export function nomDeCapture(page, theme, taille) {
  return `pages-acces/${page.id}_${theme}_${taille}.png`
}

/**
 * (a) L'interface d'avant #801 : le titre est posé sur une carte BLANCHE (le premier fond opaque au-dessus de lui),
 * qui contient le formulaire, large de 28rem au plus, centrée en grand écran, sur un dégradé.
 * @param {{ carte: null|{ fond: string, largeur: number, gauche: number, droite: number, contientFormulaire: boolean },
 *   degrade: boolean, fenetre: number }} mesure
 * @param {{ formulaire: boolean }} page
 * @param {'grand'|'telephone'} taille
 */
export function controlerLaMiseEnPage(mesure, page, taille) {
  const { carte } = mesure
  if (!carte) return 'le titre n’est posé sur aucun fond opaque : pas de carte'
  const defauts = []
  if (carte.fond !== BLANC) defauts.push(`le titre est posé sur un fond ${carte.fond}, pas sur une carte blanche`)
  if (!mesure.degrade) defauts.push('aucun dégradé derrière la carte')
  if (carte.largeur > CARTE_LARGEUR_MAX) defauts.push(`carte large de ${Math.round(carte.largeur)}px (28rem au plus)`)
  if (page.formulaire && !carte.contientFormulaire) defauts.push('le formulaire n’est pas dans la carte')
  if (taille === 'grand' && Math.abs(carte.gauche - (mesure.fenetre - carte.droite)) > 2) {
    defauts.push(`carte non centrée (${Math.round(carte.gauche)}px à gauche, ${Math.round(mesure.fenetre - carte.droite)}px à droite)`)
  }
  return defauts.join(' ; ') || null
}

/** Une couleur de texte semi-transparente, posée sur son fond opaque. */
export function melanger(avant, fond) {
  const a = avant.a ?? 1
  const m = (x, y) => Math.round(x * a + y * (1 - a))
  return { r: m(avant.r, fond.r), g: m(avant.g, fond.g), b: m(avant.b, fond.b), a: 1 }
}

/** Le contraste d'un texte sur son fond, arrondi au centième ; null quand le fond n'est pas une couleur opaque lue. */
export function contrasteDuTexte({ couleur, fond }) {
  const c = lireCouleur(couleur)
  const f = lireCouleur(fond)
  if (!c || !f || f.a !== 1) return null
  return Math.round(contraste(melanger(c, f), f) * 100) / 100
}

/**
 * (b) Chaque texte visible de la page se lit : contraste ≥ 4,5:1 sur le premier fond opaque au-dessus de lui. Un texte
 * posé sur un dégradé (aucun fond opaque avant lui) n'est pas mesurable : il est signalé, jamais réputé lisible.
 * @param {{ texte: string, couleur: string, fond: string|null, surDegrade: boolean }[]} textes
 * @returns {{ defaut: string|null, pire: null|{ texte: string, rapport: number } }}
 */
export function controlerLesContrastes(textes) {
  if (!textes.length) return { defaut: 'aucun texte lu sur la page', pire: null }
  const lus = textes.map((t) => ({ ...t, rapport: t.surDegrade ? null : contrasteDuTexte(t) }))
  const illisibles = lus.filter((t) => t.rapport !== null && t.rapport < CONTRASTE_TEXTE_MIN).sort((x, y) => x.rapport - y.rapport)
  const nonMesures = lus.filter((t) => t.rapport === null)
  const mesures = lus.filter((t) => t.rapport !== null).sort((x, y) => x.rapport - y.rapport)
  const pire = mesures[0] ? { texte: mesures[0].texte, rapport: mesures[0].rapport } : null
  const defauts = []
  if (illisibles.length) {
    const liste = illisibles.slice(0, 5).map((t) => `« ${t.texte.slice(0, 40)} » ${t.rapport}:1 (${t.couleur} sur ${t.fond})`)
    defauts.push(`${illisibles.length} texte(s) sous 4,5:1 : ${liste.join(' ; ')}`)
  }
  if (nonMesures.length) {
    defauts.push(`${nonMesures.length} texte(s) sur un dégradé ou un fond illisible, contraste non mesurable : ${nonMesures.slice(0, 3).map((t) => `« ${t.texte.slice(0, 30)} »`).join(', ')}`)
  }
  return { defaut: defauts.join(' ; ') || null, pire }
}

/** Le résumé lisible du parcours. */
export function resumeMarkdown(controles, captures) {
  const rouges = controles.filter((c) => c.verdict === 'ROUGE').length
  return [
    `### #843 — les pages d'accès, interface d'avant #801 : ${controles.length} contrôles, ${rouges} ROUGE`,
    '',
    '| Contrôle | Verdict | Défaut | Mesure |',
    '|---|---|---|---|',
    ...controles.map((c) => `| ${c.controle} | ${c.verdict} | ${c.defaut ?? ''} | ${c.mesure ?? ''} |`),
    '',
    `## Captures (${captures.length})`,
    '',
    ...captures.map((c) => `- ${c}`),
    '',
  ].join('\n')
}

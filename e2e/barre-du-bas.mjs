// #860 (remarque n° 9 du test 2) — les constats du parcours « barre du bas au téléphone », purs pour être testés
// (tests/unit/e2eBarreDuBas860.test.js). Le parcours est e2e/parcours-barre-du-bas.mjs.
//
// Décision du user : « Supprime les titres et garde les icônes. » Pour chaque rôle qui a la barre (supradmin, admin,
// coordinateur, enseignant, apprenant), au téléphone (390px), dans les deux thèmes :
//   - la barre ne porte que des icônes : aucun texte rendu, chaque lien a un `aria-label` (le nom lu) ;
//   - au plus 5 icônes, celles décidées pour le rôle, dans l'ordre du menu ; la barre ne défile pas ;
//   - chaque icône est une cible d'au moins 44×44px, et RIEN ne la recouvre : `elementFromPoint` en son centre rend
//     l'icône elle-même (sinon, le constat dit ce qui est touché à sa place) ;
//   - toucher l'icône mène à sa page, et l'icône de la page courante est marquée (classe `active`, `aria-current`) ;
//   - les autres entrées sont au menu ☰ : aucune icône de la barre n'y est répétée.
//
// Les entrées attendues sont RECOPIÉES de src/constants/navigation.js (`barreDuBas: true`) : l'outil est copié seul en
// CI. Leur égalité avec le front est verrouillée par tests/unit/e2eBarreDuBas860.test.js.
import { contrasteDuTexte } from './pages-acces.mjs'

export const TELEPHONE_860 = Object.freeze({ nom: 'telephone', width: 390, height: 844 })
export const THEMES_860 = Object.freeze([Object.freeze({ nom: 'clair', sombre: false }), Object.freeze({ nom: 'sombre', sombre: true })])
export const BARRE_MAX_860 = 5
export const CIBLE_MIN_860 = 44
// WCAG 1.4.11 : une icône qui porte seule le sens est un composant d'interface (≥ 3:1 sur son fond).
export const CONTRASTE_ICONE_MIN = 3

/** Les icônes de la barre, par rôle, dans l'ordre du menu (aucune n'est soumise à une capacité : même barre dans les deux volets). */
export const BARRE_DU_BAS_860 = Object.freeze({
  supradmin: Object.freeze(['/admin/institutions', '/admin/school-requests', '/admin/audit-log']),
  admin: Object.freeze(['/admin/dashboard', '/admin/users', '/admin/classes', '/admin/seances', '/admin/visioconferences']),
  coordinateur: Object.freeze(['/admin/dashboard', '/coordinateur/evaluations', '/admin/hub', '/admin/evaluations/results', '/coordinateur/seances']),
  enseignant: Object.freeze(['/teacher/dashboard', '/teacher/seances', '/teacher/schedule', '/teacher/hub', '/teacher/evaluations']),
  etudiant: Object.freeze(['/student/dashboard', '/student/courses', '/student/schedule', '/student/evaluations-list', '/student/grades']),
})
export const ROLES_860 = Object.freeze(Object.keys(BARRE_DU_BAS_860))

/** Le nom d'une capture, le même avant et après : `barre-du-bas/<rôle>_<vue>_telephone_<thème>.png`. */
export const nomDeCapture = (role, vue, theme) => `barre-du-bas/${role}_${vue}_telephone_${theme}.png`

const court = (v) => String(v ?? '(rien)').replace(/\s+/g, ' ').trim().slice(0, 240) || '(rien)'
const constat = (libelle, vert, valeur) => ({ libelle, vert: Boolean(vert), ...(vert ? {} : { lu: court(valeur) }) })

/**
 * Les constats de la barre lue sur une page.
 * @param {string} role
 * @param {null|{ texte: string, largeurContenu: number, largeurVisible: number, fond: string|null,
 *   icones: { vers: string, nom: string|null, largeur: number, hauteur: number, touche: string, couleur: string|null }[] }} barre
 *   `touche` vaut 'soi' quand `elementFromPoint` au centre rend l'icône (ou un de ses enfants), sinon ce qui est touché
 *   (« hors de l'écran » quand le centre sort de la fenêtre).
 * @param {{ debordementPage?: number }} [page]
 * @returns {{ libelle: string, vert: boolean, lu?: string }[]}
 */
export function constaterLaBarre(role, barre, { debordementPage = 0 } = {}) {
  if (!barre) return [constat('la barre du bas est affichée au téléphone', false, 'aucune nav.bottom-nav')]
  const attendu = BARRE_DU_BAS_860[role] ?? []
  const vers = barre.icones.map((i) => i.vers)
  const out = [
    constat(`au plus ${BARRE_MAX_860} icônes`, barre.icones.length <= BARRE_MAX_860, `${barre.icones.length} icônes`),
    constat(`les icônes du rôle, dans l’ordre : ${attendu.join(', ')}`, vers.join(' ') === attendu.join(' '), vers.join(', ')),
    constat('aucun texte dans la barre (icônes seules)', barre.texte.trim() === '', barre.texte),
    constat('la barre ne défile pas (rien ne sort du bord)', barre.largeurContenu <= barre.largeurVisible, `${barre.largeurContenu}px de contenu pour ${barre.largeurVisible}px visibles`),
    constat('aucun défilement horizontal de la page', debordementPage <= 0, `${debordementPage}px de trop`),
  ]
  for (const icone of barre.icones) {
    const quoi = `l’icône ${icone.vers}`
    out.push(constat(`${quoi} a un nom lu (aria-label)`, Boolean(icone.nom && icone.nom.trim()), icone.nom))
    out.push(constat(`${quoi} est une cible d’au moins ${CIBLE_MIN_860}×${CIBLE_MIN_860}px`, icone.largeur >= CIBLE_MIN_860 && icone.hauteur >= CIBLE_MIN_860, `${Math.round(icone.largeur)}×${Math.round(icone.hauteur)}px`))
    out.push(constaterLeRecouvrement(icone))
    const rapport = icone.couleur && barre.fond ? contrasteDuTexte({ couleur: icone.couleur, fond: barre.fond }) : null
    out.push(constat(`${quoi} se voit (≥ ${CONTRASTE_ICONE_MIN}:1 sur la barre)`, rapport !== null && rapport >= CONTRASTE_ICONE_MIN, `${rapport ?? 'non mesurable'}:1 (${icone.couleur} sur ${barre.fond})`))
  }
  return out
}

/** Rien ne recouvre l'icône : `elementFromPoint` en son centre rend l'icône elle-même (sinon, ce qui est touché). */
export const constaterLeRecouvrement = (icone) =>
  constat(`rien ne recouvre l’icône ${icone.vers} (elementFromPoint en son centre)`, icone.touche === 'soi', icone.touche)

/**
 * Le constat d'un toucher : la page atteinte est celle de l'icône, et c'est elle qui est marquée active.
 * @param {string} vers le chemin de l'icône touchée
 * @param {{ chemin: string, actives: string[], courante: string[] }} apres le chemin lu après le toucher, les icônes de
 *   classe `active` et celles qui portent `aria-current="page"`
 */
export function constaterLeToucher(vers, apres) {
  const arrive = apres.chemin === vers || apres.chemin.startsWith(`${vers}/`)
  return [
    constat(`toucher ${vers} mène à sa page`, arrive, apres.chemin),
    constat(`sur ${vers}, seule son icône est mise en évidence (active, aria-current)`,
      apres.actives.join(' ') === vers && apres.courante.join(' ') === vers,
      `active : ${apres.actives.join(', ') || '(aucune)'} ; aria-current : ${apres.courante.join(', ') || '(aucune)'}`),
  ]
}

/**
 * Le menu ☰ : il s'ouvre, et ne répète aucune icône de la barre (les autres entrées y passent).
 * @param {string} role
 * @param {null|string[]} liens les chemins des liens du tiroir ouvert (null : le tiroir ne s'est pas ouvert)
 */
export function constaterLeMenu(role, liens) {
  if (liens === null) return [constat('le menu ☰ s’ouvre', false, 'aucun .mobile-sidebar')]
  const repetes = liens.filter((l) => (BARRE_DU_BAS_860[role] ?? []).includes(l))
  return [
    constat('le menu ☰ s’ouvre', true),
    constat('le menu ☰ ne répète aucune icône de la barre', repetes.length === 0, repetes.join(', ')),
  ]
}

/**
 * Le résumé : une section par rôle ; un rôle non joué, ou un échec du parcours, est ROUGE avec sa raison.
 * @param {{ role: string, vue: string, theme: string, constats: { libelle: string, vert: boolean, lu?: string }[] }[]} resultats
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumer(resultats, { echecs = [] } = {}) {
  const lignes = ['### Barre du bas au téléphone, icônes seules (#860)', '']
  let vert = echecs.length === 0
  for (const e of echecs) lignes.push(`- ROUGE : ${e}`)
  for (const role of ROLES_860) {
    if (!resultats.some((r) => r.role === role)) {
      vert = false
      lignes.push(`- ROUGE : le rôle ${role} n’a pas été joué`)
    }
  }
  if (echecs.length || lignes.length > 2) lignes.push('')
  for (const r of resultats) {
    lignes.push(`#### ${r.role}, ${r.vue}, ${r.theme}`)
    if (!r.constats.length) {
      vert = false
      lignes.push('- ROUGE : aucun constat')
    }
    for (const c of r.constats) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle}${c.lu !== undefined ? ` — lu : « ${c.lu} »` : ''}`)
    }
    lignes.push('')
  }
  lignes.push(`Captures : \`captures/barre-du-bas/<rôle>_<vue>_telephone_{clair,sombre}.png\`. Verdict : ${vert ? 'VERT' : 'ROUGE'}.`)
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

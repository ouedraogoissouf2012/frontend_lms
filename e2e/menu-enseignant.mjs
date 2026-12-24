// #858 (remarque n° 8 du test 2) — les constats du parcours « Mes séances » au menu de l'enseignant
// (e2e/parcours-menu-enseignant.mjs), purs pour être testés.
//
// Le constat d'origine : « côté enseignant, dans la barre latérale, je ne vois pas Séances ». L'enseignant connecté lit
// son menu (la barre latérale au grand écran, la barre du bas au téléphone, #860) : « Mes séances » est la 2e entrée
// (juste après le tableau de bord), elle est
// unique, elle mène à /teacher/seances, et la page « Mes Séances » s'affiche après le clic.
export { THEMES } from './sans-na.mjs'

export const ENTREE = Object.freeze({ libelle: 'Mes séances', cible: '/teacher/seances' })
/** La position attendue, comptée à partir de 1. */
export const POSITION = 2
/** Le titre de la page /teacher/seances (TeacherSeances.vue), lu dans son en-tête et non dans la barre du haut. */
export const TITRE_PAGE = 'Mes Séances'

/**
 * Où lire le menu, par taille : le lien, et le geste qui l'ouvre. #860 : au téléphone, « Mes séances » est une icône
 * de la barre du bas (2e, après le tableau de bord), nommée par son `aria-label`, et n'est plus répétée au tiroir ☰.
 */
export const MENUS = Object.freeze({
  grand: Object.freeze({ lien: '.modern-sidebar a.nav-item', ouvrir: null, ouvert: '.modern-sidebar' }),
  telephone: Object.freeze({ lien: 'nav.bottom-nav a.nav-item', ouvrir: null, ouvert: 'nav.bottom-nav' }),
})
export const LIBELLE = '.nav-text'
export const EN_TETE_PAGE = '.seances-container .page-header .page-title'

/** Le nom d'une capture, le même avant et après : `captures/menu-enseignant/<menu|page>_<taille>_<thème>.png`. */
export const nomDeCapture = (quoi, taille, theme) => `${quoi}_${taille}_${theme}.png`

/** L'index (à partir de 0) de l'entrée attendue dans le menu lu, ou -1. */
export const indexDeLEntree = (menu) => menu.findIndex((e) => e.libelle === ENTREE.libelle)

/**
 * Les constats d'une lecture, à une taille.
 * @param {{ menu: { libelle: string, href: string|null }[], arrivee: string|null, titre: string|null }} lu
 * @returns {{ libelle: string, vert: boolean, lu?: string }[]}
 */
export function constater(lu) {
  const constat = (libelle, vert, valeur) => ({ libelle, vert, ...(vert ? {} : { lu: String(valeur ?? '(rien)').slice(0, 200) }) })
  const enPosition = lu.menu[POSITION - 1]
  const occurrences = lu.menu.filter((e) => e.libelle === ENTREE.libelle).length
  const liste = lu.menu.map((e) => e.libelle).join(' | ') || '(menu vide)'
  return [
    constat(`« ${ENTREE.libelle} » est la ${POSITION}e entrée du menu`, enPosition?.libelle === ENTREE.libelle, liste),
    constat(`la ${POSITION}e entrée mène à ${ENTREE.cible}`, enPosition?.href === ENTREE.cible, enPosition?.href),
    constat(`une seule entrée « ${ENTREE.libelle} »`, occurrences === 1, `${occurrences} entrée(s)`),
    constat(`le clic mène à ${ENTREE.cible}`, lu.arrivee === ENTREE.cible, lu.arrivee ?? 'aucun clic : entrée absente'),
    constat(`la page « ${TITRE_PAGE} » s'affiche`, lu.titre === TITRE_PAGE, lu.titre),
  ]
}

/**
 * Le résumé : une section par taille ; un échec du parcours est ROUGE avec sa raison.
 * @returns {{ markdown: string, vert: boolean }}
 */
export function resumer(resultats) {
  const lignes = [`### « ${ENTREE.libelle} » au menu de l’enseignant (#858)`, '']
  let vert = resultats.length > 0
  for (const r of resultats) {
    lignes.push(`#### ${r.taille}`)
    if (r.echec) { vert = false; lignes.push(`- ROUGE : ${r.echec}`) }
    for (const c of r.constats ?? []) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle}${c.lu !== undefined ? ` — lu : « ${c.lu} »` : ''}`)
    }
    if (r.menu?.length) lignes.push(`- menu lu : ${r.menu.map((e) => `${e.libelle} (${e.href})`).join(' ; ')}`)
    if (r.barreDuBas?.length) lignes.push(`- barre du bas lue (hors verdict) : ${r.barreDuBas.join(' | ')}`)
    lignes.push('')
  }
  lignes.push('Captures : `captures/menu-enseignant/{menu,page}_{grand,telephone}_{clair,sombre}.png`. Verdict : ' + (vert ? 'VERT' : 'ROUGE') + '.')
  return { markdown: `${lignes.join('\n')}\n`, vert }
}

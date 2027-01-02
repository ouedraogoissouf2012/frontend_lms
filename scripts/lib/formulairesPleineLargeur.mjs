/**
 * #778 — garde « un formulaire occupe toute la largeur de la page » (remarque n° 1 du test de bout en bout du 12/12).
 *
 * Un formulaire est BRIDÉ quand une borne de largeur s'applique à lui, à un élément qui le contient dans la page, ou à
 * l'un de ses champs. La borne se cache rarement dans le fichier du <form> : elle est sur le conteneur de la page qui
 * l'accueille (52rem, 1024px…), dans une feuille partagée (.cal-page), ou dans la taille de la modale. La garde lit
 * donc les gabarits comme du CODE (arbre de @vue/compiler-sfc) :
 *
 * 1. un composant PORTE un formulaire en page quand son gabarit contient un <form>, ou un composant qui en porte un,
 *    sans passer par une <Modal> (une modale est en surimpression : la page ne la borne pas) ;
 * 2. dans chaque gabarit, les éléments SOUMIS sont : ceux qui contiennent un formulaire en page (conteneurs), le
 *    <form> lui-même, tout élément du formulaire, et ses champs de saisie ;
 * 3. un élément soumis est bridé par une classe Tailwind (max-w-*, container, w-<n>), un style en ligne, ou une règle
 *    d'une feuille qui l'habille (bloc du composant, feuilles qu'il importe, feuilles globales, règles :deep) ;
 * 4. une <Modal> qui contient un formulaire prend la taille `formulaire` (toute la largeur de la fenêtre) ;
 * 5. un composant qui REÇOIT un formulaire par sa fente (<slot>) — gabarit de page, mise en page, modale à fente — est
 *    jugé comme un conteneur : sa borne bride le formulaire reçu.
 *
 * Les champs du formulaire et ses conteneurs n'ont droit à aucune largeur imposée ; tout élément du formulaire n'a droit
 * à aucune borne maximale. Fail-closed : un bloc de style d'une langue inconnue, un import introuvable, ou une analyse
 * qui ne trouve aucun formulaire est une ERREUR, jamais un vert.
 */
import { parse as parseSfc } from '@vue/compiler-sfc'
import { posix } from 'node:path'
import { composeFinal, composeHabille, genreDeDeclaration, reglesDeLaFeuille, sansEnveloppeVue } from './formulairesStyles.mjs'

export const MODALE = 'src/components/ui/Modal.vue'
export const TAILLE_FORMULAIRE = 'formulaire'

/** Les feuilles globales, importées par src/main.js (les feuilles de paquets tiers ne bornent aucun formulaire). */
export const FEUILLES_GLOBALES = Object.freeze(['src/style.css', 'src/assets/styles/themes.css', 'src/assets/styles/mobile-responsive.css'])

/**
 * Bornes VOULUES, une par une : chaque entrée excepte exactement une violation (fichier, règle, détail) — jamais un
 * fichier entier, jamais une règle. Toute autre borne sur ces fichiers, ou la même ailleurs, reste une violation.
 */
const RAISON_843 = 'décision du user 14/12, #843 : les pages d’accès retrouvent leur interface d’avant #801, une carte blanche (max-w-md) centrée sur un dégradé'
export const EXCEPTIONS_DECISION_USER_843 = Object.freeze(
  ['src/views/ActivateAccount.vue', 'src/views/ForgotPassword.vue', 'src/views/Login.vue']
    .map((fichier) => Object.freeze({ fichier, regle: 'classe', detail: '<div> (conteneur) porte « max-w-md »', raison: RAISON_843 })),
)

// #847 : /ouvrir-une-ecole a quitté la carte de #843 pour la maquette « Proposition 2 » validée par le user.
const RAISON_847 = 'décision du user 14/12, #847 : la maquette « Proposition 2 » de /ouvrir-une-ecole met le formulaire dans une colonne de 440px, à côté d’un panneau'
export const EXCEPTIONS_DECISION_USER_847 = Object.freeze([
  Object.freeze({ fichier: 'src/views/SchoolRequest.vue', regle: 'classe', detail: '<div> (conteneur) porte « max-w-[440px] »', raison: RAISON_847 }),
])

// #856 : « Rejoindre une classe » suit la maquette validée par le user, une carte de 480px au plus, centrée.
const RAISON_856 = 'décision du user 15/12, #856 : la maquette « Rejoindre une classe » met le formulaire dans une carte de 480px au plus, centrée dans la page'
export const EXCEPTIONS_DECISION_USER_856 = Object.freeze([
  Object.freeze({ fichier: 'src/views/student/StudentJoinClass.vue', regle: 'classe', detail: '<section> (conteneur) porte « max-w-[480px] »', raison: RAISON_856 }),
])

// #867 : la décision du 23/12 remplace #778 pour les créations ; elles s'ouvrent en fenêtre modale (lg) sur la liste :
// « Nouvelle classe » (#867-a), « Nouvelle session » et « Nouvelle formation » (#867-b).
const RAISON_867 = 'décision du user 23/12, #867 : les formulaires de création s’ouvrent en fenêtre modale sur la liste, pas en pleine largeur'
const FENETRE_LG_867 = '<Modal> qui contient un formulaire : size="lg" au lieu de size="formulaire"'
export const EXCEPTIONS_DECISION_USER_867 = Object.freeze([
  'src/components/admin/NouvelleClasseFenetre.vue',
  'src/components/admin/sessions/NouvelleFormationFenetre.vue',
  'src/components/admin/sessions/NouvelleSessionFenetre.vue',
].map((fichier) => Object.freeze({ fichier, regle: 'modale', detail: FENETRE_LG_867, raison: RAISON_867 })))

const EXCEPTIONS_DECISIONS_USER = Object.freeze([
  ...EXCEPTIONS_DECISION_USER_843, ...EXCEPTIONS_DECISION_USER_847, ...EXCEPTIONS_DECISION_USER_856, ...EXCEPTIONS_DECISION_USER_867,
])

/**
 * Sépare les violations exceptées (égalité exacte du fichier, de la règle et du détail) des autres.
 * @param {{ fichier: string, regle: string, detail: string }[]} violations
 * @param {readonly { fichier: string, regle: string, detail: string }[]} exceptions
 * @returns {{ restantes: object[], exceptees: object[] }}
 */
export function appliquerLesExceptions(violations, exceptions = EXCEPTIONS_DECISIONS_USER) {
  const excepte = (v) => exceptions.some((e) => e.fichier === v.fichier && e.regle === v.regle && e.detail === v.detail)
  return { restantes: violations.filter((v) => !excepte(v)), exceptees: violations.filter(excepte) }
}

const ELEMENT = 1
const ATTRIBUT = 6
const DIRECTIVE = 7
const CHAMPS = new Set(['input', 'select', 'textarea'])
const SAISIES_SANS_LARGEUR = new Set(['checkbox', 'radio', 'hidden', 'file', 'range', 'color', 'submit', 'button', 'reset', 'image'])

/** Classes Tailwind qui bornent : `max-w-*` (hors full/none), `container` ; et largeurs imposées `w-<n>`, `w-[…]`. */
const TW_BORNE = /^(?:[\w-]+:)*(?:max-w-(?!none$|full$)\S+|container)$/
const TW_LARGEUR = /^(?:[\w-]+:)*w-(?:\d|\[|px$)/

const enPascal = (balise) => balise.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())

const sansCommentairesJs = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

/** Chemin d'un import, relatif à la racine du dépôt (`@/` vaut `src/`). */
function cheminImporte(depuis, cible) {
  if (cible.startsWith('@/')) return posix.join('src', cible.slice(2))
  if (cible.startsWith('.')) return posix.join(posix.dirname(depuis), cible)
  return null
}

/** Lecture d'un composant : arbre du gabarit, composants importés, feuilles importées, blocs de style. */
export function lireComposant(fichier, source) {
  const { descriptor, errors } = parseSfc(source, { filename: fichier })
  if (errors.length) throw new Error(`${fichier} : composant illisible (${errors[0].message ?? errors[0]})`)
  const script = sansCommentairesJs(`${descriptor.script?.content ?? ''}\n${descriptor.scriptSetup?.content ?? ''}`)
  const composants = new Map()
  for (const m of script.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+\.vue)['"]/g)) {
    const chemin = cheminImporte(fichier, m[2])
    if (chemin) composants.set(m[1], chemin)
  }
  const feuilles = [...script.matchAll(/import\s+['"]([^'"]+\.s?css)['"]/g)].map((m) => cheminImporte(fichier, m[1])).filter(Boolean)
  for (const bloc of descriptor.styles) {
    if (bloc.lang && !['css', 'scss'].includes(bloc.lang)) throw new Error(`${fichier} : bloc de style en « ${bloc.lang} », illisible`)
  }
  return { fichier, racine: descriptor.template?.ast ?? null, composants, feuilles, styles: descriptor.styles }
}

/** Les attributs d'un élément utiles à la garde : classes, style en ligne, taille statique ou liée, type de saisie. */
function attributsDe(noeud) {
  const classes = new Set()
  let style = ''
  let taille = null
  let tailleLiee = false
  let type = null
  for (const p of noeud.props) {
    if (p.type === ATTRIBUT) {
      if (p.name === 'class') (p.value?.content ?? '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c))
      if (p.name === 'style') style = p.value?.content ?? ''
      if (p.name === 'size') taille = p.value?.content ?? ''
      if (p.name === 'type') type = (p.value?.content ?? '').toLowerCase()
    } else if (p.type === DIRECTIVE && p.name === 'bind' && p.arg?.content === 'class') {
      // Classes liées : les chaînes littérales et les clés d'objet (conservateur : tout ce qui PEUT s'appliquer).
      const exp = p.exp?.content ?? ''
      for (const m of exp.matchAll(/(['"`])((?:(?!\1).)*)\1/g)) m[2].split(/\s+/).filter((c) => c && !c.includes('${')).forEach((c) => classes.add(c))
      for (const m of exp.matchAll(/([\w-]+)\s*:/g)) classes.add(m[1])
    } else if (p.type === DIRECTIVE && p.name === 'bind' && p.arg?.content === 'size') {
      tailleLiee = true
    }
  }
  return { classes, style, taille, tailleLiee, type }
}

const elementsEnfants = (noeud) => (noeud.children ?? []).filter((n) => n.type === ELEMENT)

/** Le fichier d'un composant utilisé dans un gabarit, ou null (élément HTML, composant global). */
function fichierDuComposant(composant, noeud) {
  return noeud.tagType === 1 ? composant.composants.get(enPascal(noeud.tag)) ?? null : null
}

const estModale = (composant, noeud) => fichierDuComposant(composant, noeud) === MODALE

/**
 * L'élément contient-il un formulaire EN PAGE (hors modale) ? `ctx.porteurs` : les fichiers connus pour en porter un ;
 * `ctx.enveloppes` : les fichiers qui en reçoivent un par leur fente (<slot>), comme un gabarit de page ou la mise en
 * page de l'application. Un <component :is> dynamique est porteur si le fichier importe un porteur (conservateur).
 */
function contientEnPage(composant, noeud, ctx) {
  if (noeud.tag === 'form') return true
  if (estModale(composant, noeud)) return false
  if (noeud.tag === 'slot' && ctx.enveloppes.has(composant.fichier)) return true
  const fichier = fichierDuComposant(composant, noeud)
  if (fichier && ctx.porteurs.has(fichier)) return true
  if (noeud.tag === 'component' && [...composant.composants.values()].some((f) => ctx.porteurs.has(f))) return true
  return elementsEnfants(noeud).some((e) => contientEnPage(composant, e, ctx))
}

/** Tous les éléments d'un gabarit, en profondeur. */
function* tousLesElements(noeud) {
  for (const e of elementsEnfants(noeud)) { yield e; yield* tousLesElements(e) }
}

/**
 * Les porteurs (fichiers qui contiennent un formulaire en page) et les enveloppes (fichiers qui en reçoivent un dans
 * leur fente), par point fixe sur les imports : une borne posée dans le gabarit d'une enveloppe bride le formulaire
 * qu'elle reçoit, elle est donc jugée comme celle d'un conteneur.
 */
export function porteursDeFormulaire(composants) {
  // Une fente ne fait pas d'une enveloppe un porteur : elle ne contient un formulaire que là où on lui en passe un.
  const ctx = { porteurs: new Set(), enveloppes: new Set() }
  for (let change = true; change;) {
    change = false
    for (const c of composants.values()) {
      if (!c.racine || ctx.porteurs.has(c.fichier)) continue
      if (elementsEnfants(c.racine).some((e) => contientEnPage(c, e, ctx))) { ctx.porteurs.add(c.fichier); change = true }
    }
  }
  for (let change = true; change;) {
    change = false
    for (const c of composants.values()) {
      if (!c.racine) continue
      for (const e of tousLesElements(c.racine)) {
        const fichier = fichierDuComposant(c, e)
        if (!fichier || fichier === MODALE || ctx.enveloppes.has(fichier)) continue
        if (elementsEnfants(e).some((x) => contientEnPage(c, x, ctx))) { ctx.enveloppes.add(fichier); change = true }
      }
    }
  }
  return ctx
}

/** Les éléments soumis d'un gabarit, avec leur rôle : conteneur, formulaire, interieur, champ. */
function elementsSoumis(composant, ctx) {
  const soumis = []
  const modales = []
  const visiter = (noeud, dansFormulaire) => {
    const attributs = attributsDe(noeud)
    const element = { balise: noeud.tag.toLowerCase(), ligne: noeud.loc.start.line, ...attributs }
    let role = null
    if (noeud.tag === 'form') role = 'formulaire'
    else if (dansFormulaire) role = CHAMPS.has(noeud.tag) && !SAISIES_SANS_LARGEUR.has(attributs.type ?? '') ? 'champ' : 'interieur'
    else if (contientEnPage(composant, noeud, ctx)) role = 'conteneur'
    if (estModale(composant, noeud) && elementsEnfants(noeud).some((e) => contientEnPage(composant, e, ctx))) modales.push(element)
    if (role) soumis.push({ ...element, role })
    for (const enfant of elementsEnfants(noeud)) visiter(enfant, dansFormulaire || noeud.tag === 'form')
  }
  if (composant.racine) elementsEnfants(composant.racine).forEach((e) => visiter(e, false))
  return { soumis, modales }
}

/** Les violations portées par les classes Tailwind et le style en ligne d'un élément soumis. */
function violationsEnLigne(fichier, element) {
  const largeurComptee = element.role !== 'interieur'
  const out = []
  for (const c of element.classes) {
    if (TW_BORNE.test(c) || (largeurComptee && TW_LARGEUR.test(c))) out.push({ fichier, ligne: element.ligne, regle: 'classe', detail: `<${element.balise}> (${element.role}) porte « ${c} »` })
  }
  for (const decl of element.style.split(';')) {
    const [prop, ...reste] = decl.split(':')
    const genre = prop && reste.length ? genreDeDeclaration(prop.trim(), reste.join(':').trim()) : null
    if (genre === 'borne' || (genre === 'largeur' && largeurComptee)) out.push({ fichier, ligne: element.ligne, regle: 'style', detail: `<${element.balise}> (${element.role}) : ${decl.trim()}` })
  }
  return out
}

/** Les violations portées par les règles de feuilles qui habillent un élément soumis. */
function violationsDesRegles(fichier, element, regles) {
  const largeurComptee = element.role !== 'interieur'
  const out = []
  for (const regle of regles) {
    const selecteur = regle.selecteurs.find((s) => { const c = composeFinal(s); return c && composeHabille(c, element) })
    if (!selecteur) continue
    for (const d of regle.declarations) {
      if (d.genre === 'largeur' && !largeurComptee) continue
      out.push({ fichier, ligne: element.ligne, regle: 'feuille', detail: `<${element.balise}> (${element.role}) habillé par « ${selecteur} » : ${d.prop}: ${d.valeur} (${d.fichier}:${d.ligne})` })
    }
  }
  return out
}

/**
 * Contrôle de tous les composants.
 * @param {string[]} fichiersVue chemins des .vue, relatifs à la racine
 * @param {(f: string) => string} lire
 * @param {(f: string) => boolean} existe
 * @returns {{ violations: object[], formulaires: number, porteurs: number, enveloppes: number, inspectes: number }}
 */
export function controlerLesFormulaires(fichiersVue, lire, existe) {
  if (!fichiersVue.length) throw new Error('aucun composant inspecté : la garde ne prouverait rien')
  const composants = new Map(fichiersVue.map((f) => [f, lireComposant(f, lire(f))]))
  // Anti faux vert : au moins un <form> lu, en page ou en modale.
  const formulaires = [...composants.values()].filter((c) => c.racine && [...tousLesElements(c.racine)].some((e) => e.tag === 'form')).length
  if (!formulaires) throw new Error('aucun formulaire trouvé : la garde ne prouverait rien')
  const ctx = porteursDeFormulaire(composants)

  const feuille = (fichier, source, ligneDebut) => reglesDeLaFeuille({ fichier, source, ligneDebut, lire, existe })
  // Un `<style src="…">` a un contenu VIDE : ses règles sont dans la feuille qu'il désigne. La lire, sinon rien n'est jugé.
  const reglesDuBloc = (c, bloc) => {
    if (!bloc.src) return feuille(c.fichier, bloc.content, bloc.loc.start.line)
    const chemin = cheminImporte(c.fichier, bloc.src)
    if (!chemin) throw new Error(`${c.fichier} : <style src="${bloc.src}"> hors du dépôt, illisible`)
    return feuille(feuilleImportee(c.fichier, chemin, existe), lire(chemin), 1)
  }
  // Règles qui s'appliquent partout : feuilles globales, blocs non scopés, et sélecteurs :deep des parents.
  const globales = FEUILLES_GLOBALES.flatMap((f) => feuille(f, lire(f), 1))
  for (const c of composants.values()) {
    for (const bloc of c.styles) {
      const regles = reglesDuBloc(c, bloc)
      if (!bloc.scoped) globales.push(...regles)
      else globales.push(...regles.filter((r) => r.selecteurs.some((s) => sansEnveloppeVue(s) !== s)))
    }
  }

  const violations = []
  for (const c of composants.values()) {
    const { soumis, modales } = elementsSoumis(c, ctx)
    for (const m of modales) {
      if (m.tailleLiee || m.taille !== TAILLE_FORMULAIRE) {
        violations.push({ fichier: c.fichier, ligne: m.ligne, regle: 'modale', detail: `<Modal> qui contient un formulaire : size="${m.taille ?? (m.tailleLiee ? '(liée)' : 'md par défaut')}" au lieu de size="${TAILLE_FORMULAIRE}"` })
      }
    }
    if (!soumis.length) continue
    const propres = [
      ...c.styles.flatMap((b) => reglesDuBloc(c, b)),
      ...c.feuilles.map((f) => feuilleImportee(c.fichier, f, existe)).flatMap((f) => feuille(f, lire(f), 1)),
    ]
    const regles = [...propres, ...globales]
    for (const element of soumis) violations.push(...violationsEnLigne(c.fichier, element), ...violationsDesRegles(c.fichier, element, regles))
  }
  return { violations: dedoublonner(violations), formulaires, porteurs: ctx.porteurs.size, enveloppes: ctx.enveloppes.size, inspectes: composants.size }
}

/** Une feuille importée par le script (déjà rapportée à la racine) ; introuvable, elle est refusée. */
function feuilleImportee(depuis, chemin, existe) {
  if (!existe(chemin)) throw new Error(`${depuis} : feuille importée « ${chemin} » introuvable`)
  return chemin
}

/** Une même règle peut être comptée deux fois (bloc scopé :deep lu comme propre ET global) : une seule violation. */
function dedoublonner(violations) {
  const vues = new Set()
  return violations.filter((v) => {
    const cle = `${v.fichier}:${v.ligne}:${v.detail}`
    if (vues.has(cle)) return false
    vues.add(cle)
    return true
  })
}

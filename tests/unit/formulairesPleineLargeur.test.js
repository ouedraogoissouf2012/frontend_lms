// @vitest-environment node
/**
 * #778 : un formulaire occupe toute la largeur de la page (remarque n° 1 du test de bout en bout du 12/12).
 *
 * La garde ROUGIT dès qu'une borne de largeur s'applique à un formulaire, à un élément qui le contient dans la page, ou
 * à l'un de ses champs ; et dès qu'une modale qui contient un formulaire n'a pas la taille `formulaire`. Mesuré sur
 * origin/dev df22f703 : 38 bornes, dont plus de la moitié hors du fichier du <form> (conteneur de la page parente,
 * feuille partagée .cal-page / .edt-page, taille de la modale, modale qui reçoit le formulaire par sa fente) — d'où
 * une lecture des gabarits comme du code.
 */
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { resolve } from 'node:path'
import { EXCEPTIONS_DECISION_USER_843, EXCEPTIONS_DECISION_USER_847, EXCEPTIONS_DECISION_USER_856, EXCEPTIONS_DECISION_USER_867, appliquerLesExceptions, controlerLesFormulaires } from '../../scripts/lib/formulairesPleineLargeur.mjs'
import { borneQuiBride, composeFinal, largeurImposee } from '../../scripts/lib/formulairesStyles.mjs'

const RACINE = resolve(__dirname, '../..')

/** Un dépôt en mémoire : `chemin => source`. Les feuilles globales sont vides par défaut. */
function depot(fichiers) {
  const tout = { 'src/style.css': '', 'src/assets/styles/themes.css': '', 'src/assets/styles/mobile-responsive.css': '', ...fichiers }
  const lire = (f) => { if (!(f in tout)) throw new Error(`absent : ${f}`); return tout[f] }
  const vues = Object.keys(tout).filter((f) => f.endsWith('.vue'))
  return () => controlerLesFormulaires(vues, lire, (f) => f in tout).violations
}

const FORMULAIRE = `<template>\n  <form class="f"><input class="champ" /></form>\n</template>\n`
const MODALE = '<template><div class="modal-container"><slot /></div></template>\n<style scoped>\n.modal-container { max-width: 500px; }\n</style>\n'

describe('#778 — la garde attrape une borne', () => {
  it('Tailwind max-w-md sur le conteneur d’un formulaire', () => {
    const v = depot({ 'src/views/A.vue': '<template>\n  <div class="w-full max-w-md">\n    <form><input /></form>\n  </div>\n</template>\n' })()
    expect(v).toEqual([expect.objectContaining({ fichier: 'src/views/A.vue', ligne: 2, regle: 'classe' })])
    expect(v[0].detail).toContain('max-w-md')
  })

  it('une max-width du bloc <style> sur le <form>, avec la ligne de la règle', () => {
    const v = depot({ 'src/views/A.vue': `${FORMULAIRE}<style scoped>\n.f {\n  max-width: 28rem;\n}\n</style>\n` })()
    expect(v).toHaveLength(1)
    expect(v[0].detail).toContain('max-width: 28rem (src/views/A.vue:6)')
  })

  it('une borne sur un CHAMP court (nombre, date) et une largeur imposée', () => {
    const v = depot({ 'src/views/A.vue': `${FORMULAIRE}<style scoped>\n.champ { max-width: 10rem; }\n.f { width: 24rem; }\n</style>\n` })()
    // Dans l'ordre du gabarit : le <form>, puis son champ.
    expect(v.map((x) => x.detail)).toEqual([expect.stringContaining('width: 24rem'), expect.stringContaining('max-width: 10rem')])
  })

  it('la borne de la PAGE PARENTE qui accueille un composant porteur de formulaire', () => {
    const v = depot({
      'src/components/F.vue': FORMULAIRE,
      'src/views/Page.vue': "<template>\n  <div class=\"page\"><Fiche /></div>\n</template>\n<script setup>\nimport Fiche from '@/components/F.vue'\n</script>\n<style scoped>\n.page { max-width: 52rem; margin: 0 auto; }\n</style>\n",
    })()
    expect(v).toEqual([expect.objectContaining({ fichier: 'src/views/Page.vue', ligne: 2, regle: 'feuille' })])
  })

  it('une borne d’une feuille importée par le script, ou par @use dans le style', () => {
    const v = depot({
      'src/components/x/partage.css': '.cal-page { max-width: 72rem; }\n',
      'src/assets/styles/_page.scss': '.edt { .corps { max-width: 64rem; } }\n',
      'src/views/A.vue': "<template>\n  <div class=\"cal-page\"><div class=\"edt\"><div class=\"corps\"><form /></div></div></div>\n</template>\n<script setup>\nimport '@/components/x/partage.css'\n</script>\n<style scoped lang=\"scss\">\n@use '../assets/styles/page';\n</style>\n",
    })()
    // Dans l'ordre du gabarit : la page (.cal-page), puis le corps (.edt .corps).
    expect(v.map((x) => x.detail)).toEqual([
      expect.stringContaining('max-width: 72rem (src/components/x/partage.css:1)'),
      expect.stringContaining('max-width: 64rem (src/assets/styles/_page.scss:1)'),
    ])
  })

  it('une borne de la feuille d’un <style src> (le bloc est vide : la règle est dans la feuille désignée)', () => {
    const v = depot({
      'src/views/tailles.css': '.f { max-width: 30rem; }\n',
      'src/views/A.vue': `${FORMULAIRE}<style scoped src="./tailles.css"></style>\n`,
    })()
    expect(v).toEqual([expect.objectContaining({ fichier: 'src/views/A.vue', detail: expect.stringContaining('max-width: 30rem (src/views/tailles.css:1)') })])
  })

  it('la borne d’une ENVELOPPE qui reçoit le formulaire par sa fente (gabarit, mise en page, modale à fente)', () => {
    const v = depot({
      'src/components/ui/Modal.vue': MODALE,
      'src/components/Cadre.vue': '<template>\n  <div class="cadre"><slot /></div>\n</template>\n<style scoped>\n.cadre { max-width: 40rem; }\n</style>\n',
      'src/components/Fenetre.vue': "<template>\n  <Modal size=\"lg\"><slot /></Modal>\n</template>\n<script setup>\nimport Modal from '@/components/ui/Modal.vue'\n</script>\n",
      'src/views/Page.vue': "<template>\n  <Cadre><form /></Cadre>\n  <Fenetre><form /></Fenetre>\n</template>\n<script setup>\nimport Cadre from '@/components/Cadre.vue'\nimport Fenetre from '@/components/Fenetre.vue'\n</script>\n",
    })()
    expect(v).toEqual([
      expect.objectContaining({ fichier: 'src/components/Cadre.vue', ligne: 2, regle: 'feuille' }),
      expect.objectContaining({ fichier: 'src/components/Fenetre.vue', ligne: 2, regle: 'modale' }),
    ])
  })

  it('une règle :deep() posée par un autre composant', () => {
    const v = depot({
      'src/views/A.vue': FORMULAIRE,
      'src/views/Parent.vue': '<template><div /></template>\n<style scoped>\n.p :deep(.champ) { max-width: 12rem; }\n</style>\n',
    })()
    expect(v).toEqual([expect.objectContaining({ fichier: 'src/views/A.vue', ligne: 2 })])
  })

  it('une <Modal> qui contient un formulaire sans la taille « formulaire » (défaut md, ou taille liée)', () => {
    const page = (attrs) => `<template>\n  <Modal ${attrs}><form /></Modal>\n</template>\n<script setup>\nimport Modal from '@/components/ui/Modal.vue'\n</script>\n`
    expect(depot({ 'src/components/ui/Modal.vue': MODALE, 'src/views/A.vue': page('') })()).toEqual([expect.objectContaining({ regle: 'modale', ligne: 2 })])
    expect(depot({ 'src/components/ui/Modal.vue': MODALE, 'src/views/A.vue': page(':size="t"') })()).toHaveLength(1)
    expect(depot({ 'src/components/ui/Modal.vue': MODALE, 'src/views/A.vue': page('size="lg"') })()).toHaveLength(1)
  })
})

describe('#778 — la garde ne crie pas', () => {
  it('sur une modale de taille « formulaire », ni sur la page qui l’ouvre (une modale est en surimpression)', () => {
    const v = depot({
      'src/components/ui/Modal.vue': MODALE,
      'src/components/M.vue': "<template>\n  <Modal size=\"formulaire\"><form /></Modal>\n</template>\n<script setup>\nimport Modal from '@/components/ui/Modal.vue'\n</script>\n",
      'src/views/Page.vue': "<template>\n  <div class=\"page\"><M /></div>\n</template>\n<script setup>\nimport M from '@/components/M.vue'\n</script>\n<style scoped>\n.page { max-width: 52rem; }\n</style>\n",
    })()
    expect(v).toEqual([])
  })

  it('sur 100 %, none, une remise à 100 % au téléphone, un mixin, une case à cocher, un texte d’aide hors largeur', () => {
    const v = depot({
      'src/views/A.vue': '<template>\n  <div class="page"><form class="f"><input class="champ" /><input type="checkbox" class="case" /><p class="aide">x</p></form></div>\n</template>\n<style scoped lang="scss">\n@mixin borne { max-width: 10rem; }\n.page { max-width: 100%; }\n.f { max-width: none; }\n@media (max-width: 768px) { .f { max-width: 100% !important; } }\n.case { width: 1.25rem; }\n.aide { width: 3rem; }\n.sr { width: 1px; }\n.p :deep(input[type="checkbox"]) { width: 18px; }\n</style>\n',
    })()
    expect(v).toEqual([])
  })

  it('sur une page sans formulaire, même bornée', () => {
    expect(depot({ 'src/views/A.vue': '<template><div class="max-w-md"><p>texte</p></div></template>\n', 'src/views/F.vue': FORMULAIRE })()).toEqual([])
  })

  it('sur une enveloppe bornée qui ne reçoit jamais de formulaire (une fente seule ne porte rien)', () => {
    const v = depot({
      'src/components/Cadre.vue': '<template>\n  <div class="cadre"><slot /></div>\n</template>\n<style scoped>\n.cadre { max-width: 40rem; }\n</style>\n',
      'src/views/Page.vue': "<template>\n  <Cadre><p>texte</p></Cadre>\n</template>\n<script setup>\nimport Cadre from '@/components/Cadre.vue'\n</script>\n",
      'src/views/F.vue': FORMULAIRE,
    })()
    expect(v).toEqual([])
  })
})

describe('#778 — la garde refuse ce qu’elle ne sait pas lire (fail-closed)', () => {
  it('un <style src> dont la feuille est absente', () => {
    expect(depot({ 'src/views/A.vue': `${FORMULAIRE}<style scoped src="./absente.css"></style>\n` })).toThrow(/introuvable/)
  })

  it('un import de feuille introuvable', () => {
    expect(depot({ 'src/views/A.vue': `${FORMULAIRE}<style scoped lang="scss">\n@use './absent';\n</style>\n` })).toThrow(/introuvable/)
  })

  it('un bloc de style d’une langue inconnue', () => {
    expect(depot({ 'src/views/A.vue': `${FORMULAIRE}<style lang="stylus">\n.f\n  max-width 10rem\n</style>\n` })).toThrow(/stylus/)
  })

  it('aucun composant, ou aucun formulaire : rien à prouver', () => {
    expect(() => controlerLesFormulaires([], () => '', () => true)).toThrow(/aucun composant/)
    expect(depot({ 'src/views/A.vue': '<template><p /></template>\n' })).toThrow(/aucun formulaire/)
  })
})

describe('#778 — lecture des valeurs et des sélecteurs', () => {
  it('borne, largeur imposée', () => {
    expect(['28rem', '500px', 'min(100%, 40rem)', '60ch !important'].every(borneQuiBride)).toBe(true)
    expect(['none', '100%', 'auto', 'unset', '100% !important'].some(borneQuiBride)).toBe(false)
    expect(['24rem', '400px', '50vw'].every(largeurImposee)).toBe(true)
    expect(['100%', '1px', '0', 'auto', '100vw', 'calc(100% - 1rem)'].some(largeurImposee)).toBe(false)
  })

  it('le dernier composé : balise, classes, type ; null pour un pseudo-élément', () => {
    expect(composeFinal('.a > .b:hover .c.d')).toEqual({ balise: null, classes: ['c', 'd'], type: null })
    expect(composeFinal('.p :deep(input[type="date"])')).toEqual({ balise: 'input', classes: [], type: 'date' })
    expect(composeFinal('.f::before')).toBeNull()
  })
})

// #843 : décision du user (14/12) — les pages d'accès retrouvent leur carte d'avant #801 (`max-w-md`). L'exception
// est EXACTE (fichier, règle, détail) : toute autre borne sur ces pages, ou la même borne ailleurs, reste rouge.
// #847 (décision du user, 14/12, modification DÉCLARÉE de ce test figé) : /ouvrir-une-ecole quitte la carte pour la
// maquette « Proposition 2 » ; il reste 3 cartes, et la colonne de 440px de la maquette a sa propre exception exacte.
const PAGES_ACCES_843 = ['src/views/ActivateAccount.vue', 'src/views/ForgotPassword.vue', 'src/views/Login.vue']
const CARTE_843 = '<div> (conteneur) porte « max-w-md »'
const COLONNE_847 = '<div> (conteneur) porte « max-w-[440px] »'
// #856 (décision du user, 15/12, modification DÉCLARÉE de ce test figé) : « Rejoindre une classe » suit sa maquette
// validée, une carte de 480px au plus centrée dans la page ; sa propre exception exacte, sur la seule vue.
const CARTE_856 = '<section> (conteneur) porte « max-w-[480px] »'

describe('#843 — l’exception de la décision du user', () => {
  it('exactement les 3 cartes des pages d’accès, figées, chacune avec sa raison', () => {
    expect(Object.isFrozen(EXCEPTIONS_DECISION_USER_843)).toBe(true)
    expect(EXCEPTIONS_DECISION_USER_843.map((e) => [e.fichier, e.regle, e.detail])).toEqual(PAGES_ACCES_843.map((f) => [f, 'classe', CARTE_843]))
    expect(EXCEPTIONS_DECISION_USER_843.every((e) => Object.isFrozen(e) && /décision du user 14\/12, #843/.test(e.raison))).toBe(true)
  })

  it('n’excepte que la borne exacte : une autre règle, un autre détail ou un autre fichier restent', () => {
    const carte = { fichier: 'src/views/Login.vue', ligne: 3, regle: 'classe', detail: CARTE_843 }
    const autres = [
      { ...carte, detail: '<input> (champ) porte « w-48 »' },
      { ...carte, regle: 'style' },
      { ...carte, fichier: 'src/views/Forum.vue' },
    ]
    expect(appliquerLesExceptions([carte, ...autres])).toEqual({ restantes: autres, exceptees: [carte] })
  })

  it('sans exception à appliquer, tout reste', () => {
    const v = [{ fichier: 'src/views/A.vue', ligne: 2, regle: 'classe', detail: CARTE_843 }]
    expect(appliquerLesExceptions(v, [])).toEqual({ restantes: v, exceptees: [] })
  })
})

describe('#847 — l’exception de la maquette validée par le user', () => {
  it('exactement la colonne de 440px de /ouvrir-une-ecole, figée, avec sa raison', () => {
    expect(Object.isFrozen(EXCEPTIONS_DECISION_USER_847)).toBe(true)
    expect(EXCEPTIONS_DECISION_USER_847.map((e) => [e.fichier, e.regle, e.detail])).toEqual([['src/views/SchoolRequest.vue', 'classe', COLONNE_847]])
    expect(EXCEPTIONS_DECISION_USER_847.every((e) => Object.isFrozen(e) && /décision du user 14\/12, #847/.test(e.raison))).toBe(true)
  })

  it('par défaut, les exceptions de #843 ET de #847 s’appliquent, chacune à son seul fichier', () => {
    const colonne = { fichier: 'src/views/SchoolRequest.vue', ligne: 9, regle: 'classe', detail: COLONNE_847 }
    const carte = { fichier: 'src/views/Login.vue', ligne: 3, regle: 'classe', detail: CARTE_843 }
    const autres = [
      { ...colonne, detail: CARTE_843 },
      { ...colonne, fichier: 'src/views/Login.vue' },
      { ...colonne, detail: '<div> (conteneur) porte « max-w-[480px] »' },
    ]
    expect(appliquerLesExceptions([colonne, carte, ...autres])).toEqual({ restantes: autres, exceptees: [colonne, carte] })
  })
})

describe('#856 — l’exception de la maquette « Rejoindre une classe »', () => {
  it('exactement la carte de 480px de la vue, figée, avec sa raison', () => {
    expect(Object.isFrozen(EXCEPTIONS_DECISION_USER_856)).toBe(true)
    expect(EXCEPTIONS_DECISION_USER_856.map((e) => [e.fichier, e.regle, e.detail])).toEqual([['src/views/student/StudentJoinClass.vue', 'classe', CARTE_856]])
    expect(EXCEPTIONS_DECISION_USER_856.every((e) => Object.isFrozen(e) && /décision du user 15\/12, #856/.test(e.raison))).toBe(true)
  })

  it('par défaut, elle s’applique à sa seule vue, et à cette seule borne', () => {
    const carte = { fichier: 'src/views/student/StudentJoinClass.vue', ligne: 4, regle: 'classe', detail: CARTE_856 }
    const autres = [
      { ...carte, fichier: 'src/views/student/StudentEmargement.vue' },
      { ...carte, detail: '<section> (conteneur) porte « max-w-[440px] »' },
      { ...carte, regle: 'style' },
    ]
    expect(appliquerLesExceptions([carte, ...autres])).toEqual({ restantes: autres, exceptees: [carte] })
  })
})

// #867-a : la décision du 23/12 remplace #778 pour les créations ; la fenêtre « Nouvelle classe » est une fenêtre
// modale de taille `lg`, pas une surimpression pleine largeur. Exception EXACTE : ce fichier, cette taille.
const FENETRE_867 = '<Modal> qui contient un formulaire : size="lg" au lieu de size="formulaire"'
// #867-b (modification DÉCLARÉE de ce test figé) : les fenêtres « Nouvelle formation » et « Nouvelle session » s'ajoutent.
const FENETRES_867 = [
  'src/components/admin/NouvelleClasseFenetre.vue',
  'src/components/admin/sessions/NouvelleFormationFenetre.vue',
  'src/components/admin/sessions/NouvelleSessionFenetre.vue',
]
describe('#867 — l’exception des fenêtres de création (classe, formation, session)', () => {
  it('exactement les trois fenêtres de création, à la taille lg, figées, avec leur raison', () => {
    expect(Object.isFrozen(EXCEPTIONS_DECISION_USER_867)).toBe(true)
    expect(EXCEPTIONS_DECISION_USER_867.map((e) => [e.fichier, e.regle, e.detail])).toEqual(FENETRES_867.map((f) => [f, 'modale', FENETRE_867]))
    expect(EXCEPTIONS_DECISION_USER_867.every((e) => Object.isFrozen(e) && /décision du user 23\/12, #867/.test(e.raison))).toBe(true)
  })

  it('elle ne couvre ni une autre fenêtre, ni une autre taille', () => {
    const fenetre = { fichier: 'src/components/admin/NouvelleClasseFenetre.vue', ligne: 2, regle: 'modale', detail: FENETRE_867 }
    const autres = [
      { ...fenetre, fichier: 'src/components/seances/SeanceCreateAction.vue' },
      { ...fenetre, fichier: 'src/components/admin/sessions/PeriodeCreation.vue' },
      { ...fenetre, detail: '<Modal> qui contient un formulaire : size="md par défaut" au lieu de size="formulaire"' },
    ]
    expect(appliquerLesExceptions([fenetre, ...autres])).toEqual({ restantes: autres, exceptees: [fenetre] })
  })
})

describe('#778 — le dépôt', () => {
  // #867-a (modification DÉCLARÉE de ce test figé) : la fenêtre « Nouvelle classe » s'ajoute aux exceptions exactes.
  // #867-b (idem) : les fenêtres « Nouvelle formation » et « Nouvelle session » aussi.
  it('aucun formulaire bridé, hors les exceptions exactes de #843, #847, #856 et #867', () => {
    const fichiers = execSync('git ls-files -- "src/*.vue"', { cwd: RACINE, encoding: 'utf8' }).split('\n').filter(Boolean)
    const lire = (f) => readFileSync(resolve(RACINE, f), 'utf8')
    const { violations, porteurs, inspectes } = controlerLesFormulaires(fichiers, lire, (f) => existsSync(resolve(RACINE, f)))
    // Anti faux vert : la garde a bien lu le dépôt (384 composants et 50 porteurs mesurés le 12/12).
    expect(inspectes).toBeGreaterThan(300)
    expect(porteurs).toBeGreaterThan(40)
    const { restantes, exceptees } = appliquerLesExceptions(violations)
    expect(restantes.map((v) => `${v.fichier}:${v.ligne} [${v.regle}] ${v.detail}`)).toEqual([])
    // Une exception qui ne sert plus (la carte retirée) ou qui couvre autre chose fait rougir ici.
    expect(exceptees.map((v) => `${v.fichier} ${v.detail}`).sort()).toEqual([
      ...PAGES_ACCES_843.map((f) => `${f} ${CARTE_843}`),
      `src/views/SchoolRequest.vue ${COLONNE_847}`,
      `src/views/student/StudentJoinClass.vue ${CARTE_856}`,
      ...FENETRES_867.map((f) => `${f} ${FENETRE_867}`),
    ].sort())
  })
})

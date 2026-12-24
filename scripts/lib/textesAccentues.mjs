/**
 * Textes de la fenêtre « Rejoindre le cours » en français correct (#859) : logique pure, sans entrée-sortie, testée.
 *
 * La garde est CIBLÉE : elle ne lit que les fichiers de la fenêtre et, depuis #897, ceux des textes du modérateur en
 * salle, et seulement leurs textes
 * VISIBLES — littéraux de chaîne du code, texte du gabarit, attributs lus à l'écran (`aria-label`, `title`,
 * `placeholder`, `alt`). Les commentaires et le style ne sont pas lus : ils ne s'affichent pas.
 *
 * Deux fautes la font rougir :
 * - une forme sans accent tirée d'un lexique FERMÉ, choisi pour qu'aucune de ses formes ne soit un mot français
 *   correct (« video », « camera »…). « sur », « a », « ou » en sont exclus : ce sont aussi des mots justes ;
 * - une élision perdue : une lettre seule `d l j n m t s c` suivie d'une espace puis d'une voyelle (« d une »).
 *
 * Elle rougit aussi si un fichier de la liste manque, ou si aucun texte n'a été lu : une garde qui ne lit rien ne
 * prouve rien.
 */

export const FICHIERS = Object.freeze([
  'src/components/visio/VisioJoinChoice.vue',
  'src/components/visio/VisioConsentFields.vue',
  'src/constants/visioConsent.js',
  // #897 : ce que le modérateur lit dans la salle pendant l'enregistrement.
  'src/components/visio/ModerationEnSalle.vue',
  'src/constants/moderationEnSalle.js',
])

const SANS_ACCENT = [
  'video', 'videos', 'camera', 'cameras', 'economie', 'economies', 'donnee', 'donnees', 'recu', 'recue', 'recues',
  'envoye', 'envoyee', 'envoyees', 'couteux', 'couteuse', 'ecran', 'ecrans', 'seance', 'seances', 'deja', 'etre',
  'complete', 'completes', 'reglage', 'reglages', 'parametres', 'apres', 'tres', 'controle', 'telechargement',
  'telecharger', 'publiee', 'supprimee', 'enregistree', 'acces', 'periode', 'lecon', 'lecons', 'etablissement',
  'reutiliser',
]

/** Une forme du lexique, isolée : ni « vidéo » ni « videoconference » ne sont elle. */
export const MOT_SANS_ACCENT = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${SANS_ACCENT.join('|')})(?![\\p{L}\\p{N}_])`, 'giu')

/** Une élision perdue : « d une », « l ecran », « n est ». */
export const ELISION_PERDUE = /(?<![\p{L}\p{N}_'’-])[dljnmtsc] (?=[aeiouyhàâéèêëîïôû])/giu

const ATTRIBUTS_LUS = /\b(?:aria-label|title|placeholder|alt)\s*=\s*"([^"]*)"/g

/** Les positions de début de ligne, pour dire `ligne:colonne` d'un décalage. */
function positions(contenu) {
  const debuts = [0]
  for (let i = 0; i < contenu.length; i += 1) if (contenu[i] === '\n') debuts.push(i + 1)
  return (decalage) => {
    let bas = 0
    let haut = debuts.length - 1
    while (bas < haut) {
      const milieu = Math.ceil((bas + haut) / 2)
      if (debuts[milieu] <= decalage) bas = milieu
      else haut = milieu - 1
    }
    return { ligne: bas + 1, colonne: decalage - debuts[bas] + 1 }
  }
}

/**
 * Un échappement à la position `j` (la barre oblique inverse) : le caractère qu'il désigne, et sa longueur dans le
 * code. ` ` rend l'espace insécable ; tout autre échappement rend le caractère qui suit. Après un échappement, la
 * colonne citée d'une faute du même littéral peut décaler de quelques caractères : la ligne reste juste.
 */
function echappement(code, j) {
  const hexa = /^u([0-9a-fA-F]{4})/.exec(code.slice(j + 1, j + 6))
  if (hexa) return [String.fromCharCode(parseInt(hexa[1], 16)), 6]
  return [code[j + 1] ?? '', 2]
}

/**
 * Les littéraux de chaîne d'un code JS, hors commentaires : `[{ debut, texte }]` (le texte sans ses guillemets).
 * Un gabarit `…${expr}…` rend son texte, et le code de ses expressions est relu comme du code.
 */
export function litteraux(code, base = 0) {
  const trouves = []
  let i = 0
  while (i < code.length) {
    const c = code[i]
    const suivant = code[i + 1]
    if (c === '/' && suivant === '/') {
      const fin = code.indexOf('\n', i)
      i = fin === -1 ? code.length : fin
    } else if (c === '/' && suivant === '*') {
      const fin = code.indexOf('*/', i + 2)
      i = fin === -1 ? code.length : fin + 2
    } else if (c === "'" || c === '"') {
      let j = i + 1
      let texte = ''
      while (j < code.length && code[j] !== c && code[j] !== '\n') {
        if (code[j] === '\\' && j + 1 < code.length) {
          const [car, longueur] = echappement(code, j)
          texte += car
          j += longueur
        } else {
          texte += code[j]
          j += 1
        }
      }
      trouves.push({ debut: base + i + 1, texte })
      i = j + 1
    } else if (c === '`') {
      let j = i + 1
      let morceau = ''
      let debutMorceau = j
      while (j < code.length && code[j] !== '`') {
        if (code[j] === '\\') {
          const [car, longueur] = echappement(code, j)
          morceau += car
          j += longueur
        } else if (code[j] === '$' && code[j + 1] === '{') {
          trouves.push({ debut: base + debutMorceau, texte: morceau })
          let profondeur = 1
          let k = j + 2
          while (k < code.length && profondeur > 0) {
            if (code[k] === '{') profondeur += 1
            else if (code[k] === '}') profondeur -= 1
            k += 1
          }
          trouves.push(...litteraux(code.slice(j + 2, k - 1), base + j + 2))
          j = k
          morceau = ''
          debutMorceau = j
        } else {
          morceau += code[j]
          j += 1
        }
      }
      trouves.push({ debut: base + debutMorceau, texte: morceau })
      i = j + 1
    } else {
      i += 1
    }
  }
  return trouves
}

/** Remplace une plage par des espaces de même longueur : les décalages restent justes. */
const effacer = (texte, motif) => texte.replace(motif, (m) => m.replace(/[^\n]/g, ' '))

/** Les textes visibles d'un gabarit Vue : texte entre balises (hors `{{ }}`), attributs lus, chaînes des `{{ }}`. */
function textesDuGabarit(gabarit, base) {
  const sansCommentaires = effacer(gabarit, /<!--[\s\S]*?-->/g)
  const trouves = []
  for (const m of sansCommentaires.matchAll(/\{\{([\s\S]*?)\}\}/g)) {
    trouves.push(...litteraux(m[1], base + m.index + 2))
  }
  for (const m of sansCommentaires.matchAll(ATTRIBUTS_LUS)) {
    trouves.push({ debut: base + m.index + m[0].indexOf('"') + 1, texte: m[1] })
  }
  const sansMoustaches = effacer(sansCommentaires, /\{\{[\s\S]*?\}\}/g)
  for (const m of sansMoustaches.matchAll(/>([^<]+)</g)) {
    trouves.push({ debut: base + m.index + 1, texte: m[1] })
  }
  return trouves
}

/**
 * Les textes visibles d'un fichier de la fenêtre : `[{ debut, texte }]`, `debut` étant le décalage dans le fichier.
 * @param {string} fichier chemin POSIX relatif à la racine du dépôt
 * @param {string} contenu
 */
export function textesVisibles(fichier, contenu) {
  const source = String(contenu)
  if (fichier.endsWith('.js') || fichier.endsWith('.mjs')) return litteraux(source)
  if (!fichier.endsWith('.vue')) return []
  const trouves = []
  const gabarit = /<template>([\s\S]*)<\/template>/.exec(source)
  if (gabarit) trouves.push(...textesDuGabarit(gabarit[1], gabarit.index + '<template>'.length))
  for (const m of source.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
    trouves.push(...litteraux(m[1], m.index + m[0].indexOf('>') + 1))
  }
  return trouves
}

/**
 * Les fautes d'un fichier : `[{ fichier, ligne, colonne, faute, extrait }]`.
 * @param {string} fichier
 * @param {string} contenu
 */
export function fautes(fichier, contenu) {
  const ou = positions(String(contenu))
  const trouvees = []
  for (const { debut, texte } of textesVisibles(fichier, contenu)) {
    for (const [faute, motif] of [['mot sans accent', MOT_SANS_ACCENT], ['élision perdue', ELISION_PERDUE]]) {
      for (const m of texte.matchAll(motif)) {
        const { ligne, colonne } = ou(debut + m.index)
        trouvees.push({ fichier, ligne, colonne, faute, extrait: `${m[0].trim()} — « ${texte.trim().slice(0, 100)} »` })
      }
    }
  }
  return trouvees.sort((a, b) => a.ligne - b.ligne || a.colonne - b.colonne)
}

/**
 * Le rapport : vert si chaque fichier est lu, qu'au moins un texte l'est, et qu'aucune faute ne reste.
 * @param {{ fichier: string, ligne: number, colonne: number, faute: string, extrait: string }[]} toutes
 * @param {{ lus: number, textes: number, absents: string[] }} lecture
 * @returns {{ vert: boolean, lignes: string[] }}
 */
export function rapport(toutes, { lus, textes, absents }) {
  if (absents.length > 0) {
    return { vert: false, lignes: [`x Fichier(s) de la fenêtre introuvable(s) : ${absents.join(', ')}. Mettez FICHIERS à jour.`] }
  }
  if (lus === 0 || textes === 0) return { vert: false, lignes: ['x Aucun texte lu : la garde ne prouve rien.'] }
  if (toutes.length === 0) {
    return { vert: true, lignes: [`OK Textes de la fenêtre « Rejoindre le cours » : ${textes} texte(s) lus dans ${lus} fichier(s), aucune faute.`] }
  }
  return {
    vert: false,
    lignes: [
      `x ${toutes.length} faute(s) dans les textes de la fenêtre « Rejoindre le cours » (#859) :`,
      ...toutes.map((o) => `  ${o.fichier}:${o.ligne}:${o.colonne}  ${o.faute} : ${o.extrait}`),
      "Écrivez le mot avec ses accents (« vidéo », « caméra »), et l'élision avec son apostrophe (« d'une »).",
    ],
  }
}

// #894 — les connexions du flux E2E complet, comptées contre le limiteur du serveur. Logique pure, testée
// (tests/unit/e2eConnexions894.test.js) ; le relevé est e2e/releve-connexions.mjs.
//
// ## Le limiteur mesuré (lms-backend, lecture seule)
//
// `POST /api/auth/login` porte `throttle:connexion` (routes/api/core.php:122). `LimitesNommees::TABLE['connexion']`
// vaut `[10, 'ip']` : 10 essais par minute, clé `connexion|<IP>` (app/Support/Http/LimitesNommees.php:34, :85). En E2E,
// TOUT vient de 127.0.0.1 : les cinq comptes du jeu, l'école KLASSCI et tous les pas partagent UN seul compteur.
//
// ## La règle simulée, celle du limiteur de Laravel
//
// `ThrottleRequests` refuse (429) quand le compteur a atteint le seuil ET que sa fenêtre court encore ; sinon il compte
// l'essai. La fenêtre s'ouvre au premier essai compté et dure 60 s. Un refus ne compte pas. Le journal du serveur
// (`php artisan serve`) donne l'instant de chaque requête à la seconde : la simulation en hérite (±1 s).

export const SEUIL_CONNEXION = 10
export const FENETRE_S = 60

/** Une ligne de requête de `php artisan serve` : « 2026-12-24 09:10:35 /api/auth/login …… ~ 0.25ms ». */
const LIGNE = /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) \/api(?:\/v1)?\/auth\/login(?![\w/-])/

/**
 * Les instants (secondes UTC) des requêtes de connexion lues dans le journal du serveur, dans l'ordre.
 * @param {string} texte
 * @returns {number[]}
 */
export function connexionsDuJournal(texte) {
  const instants = []
  for (const ligne of String(texte ?? '').split(/\r?\n/)) {
    const m = LIGNE.exec(ligne)
    if (m) instants.push(Date.parse(`${m[1]}T${m[2]}Z`) / 1000)
  }
  return instants.sort((a, b) => a - b)
}

/**
 * Rejoue le limiteur sur les instants : les essais qu'il aurait refusés (429).
 * @param {number[]} instants secondes, triées
 * @returns {number[]} les instants refusés
 */
export function refusDuLimiteur(instants, { seuil = SEUIL_CONNEXION, fenetre = FENETRE_S } = {}) {
  const refusees = []
  let debut = null
  let comptes = 0
  for (const t of instants) {
    if (debut === null || t >= debut + fenetre) {
      debut = t
      comptes = 0
    }
    if (comptes >= seuil) {
      refusees.push(t)
      continue
    }
    comptes += 1
  }
  return refusees
}

/** Le plus grand nombre de connexions dans une fenêtre GLISSANTE de `fenetre` secondes, et son début. */
export function pireFenetre(instants, fenetre = FENETRE_S) {
  let pire = { nombre: 0, debut: null }
  let gauche = 0
  for (let droite = 0; droite < instants.length; droite += 1) {
    while (instants[droite] - instants[gauche] >= fenetre) gauche += 1
    const nombre = droite - gauche + 1
    if (nombre > pire.nombre) pire = { nombre, debut: instants[gauche] }
  }
  return pire
}

/** Le nombre de connexions par minute d'horloge : `[{ minute: 'HH:MM', nombre }]`. */
export function parMinute(instants) {
  const compte = new Map()
  for (const t of instants) {
    const minute = new Date(t * 1000).toISOString().slice(11, 16)
    compte.set(minute, (compte.get(minute) ?? 0) + 1)
  }
  return [...compte].map(([minute, nombre]) => ({ minute, nombre }))
}

const heure = (t) => new Date(t * 1000).toISOString().slice(11, 19)

/**
 * Le relevé : VERT seulement si des connexions ont été lues et qu'aucune n'aurait été refusée.
 * @param {number[]} instants
 * @returns {{ vert: boolean, markdown: string, mesure: object }}
 */
export function releve(instants) {
  const refusees = refusDuLimiteur(instants)
  const pire = pireFenetre(instants)
  const minutes = parMinute(instants)
  const vert = instants.length > 0 && refusees.length === 0
  const lignes = [
    '### Connexions du flux E2E contre le limiteur du serveur (#894)',
    '',
    `Limiteur : \`throttle:connexion\`, ${SEUIL_CONNEXION} essais par minute et par IP ; en E2E, une seule IP (127.0.0.1).`,
    '',
    `- Connexions lues dans le journal du serveur : ${instants.length}`,
    `- Pire fenêtre glissante de ${FENETRE_S} s : ${pire.nombre}${pire.debut === null ? '' : ` (à partir de ${heure(pire.debut)} UTC)`}`,
    `- Minute d'horloge la plus chargée : ${Math.max(0, ...minutes.map((m) => m.nombre))}`,
    `- Essais que le limiteur aurait refusés (429) : ${refusees.length}${refusees.length ? ` — à ${refusees.map(heure).join(', ')} UTC` : ''}`,
    '',
    `Par minute (UTC) : ${minutes.map((m) => `${m.minute}=${m.nombre}`).join(' · ') || '(aucune)'}`,
    '',
    instants.length === 0
      ? 'Verdict : ROUGE (aucune connexion lue : le relevé ne prouve rien).'
      : `Verdict : ${vert ? 'VERT' : 'ROUGE'}.`,
  ]
  return { vert, markdown: `${lignes.join('\n')}\n`, mesure: { total: instants.length, pire, refusees: refusees.map(heure), minutes } }
}

// La connexion par l'ÉCRAN, commune au parcours des écrans et aux parcours fonctionnels.
//
// #894 : le serveur limite la connexion à 10 essais par minute et par IP (`throttle:connexion`,
// lms-backend app/Support/Http/LimitesNommees.php:34). En E2E, TOUT vient de 127.0.0.1 : les comptes et les pas
// partagent un seul compteur. Les pas s'enchaînant vite (#856 → #858 → #860 → #861 : 13 connexions en un peu plus
// d'une minute), un essai était refusé (« Trop de requêtes en peu de temps ») au hasard des durées.
//
// Le correctif est ICI, côté outil : chaque connexion est RÉSERVÉE dans un journal partagé par tous les pas (un
// fichier, chaque pas étant un processus), et attend quand le budget de la fenêtre est pris. Le seuil du serveur ne
// change pas, et son limiteur reste actif en E2E.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

/**
 * Au plus 8 connexions par fenêtre GLISSANTE de 65 s. La marge sous le seuil du serveur (10 par 60 s) couvre les
 * connexions qui ne passent pas par ce journal (le montage de l'école, ecole-lms.ps1, avant les parcours) et
 * l'arrondi à la seconde du compteur du serveur. Une fenêtre glissante bornée tient toute fenêtre fixe du serveur.
 */
export const BUDGET_CONNEXIONS = 8
export const FENETRE_CONNEXIONS_MS = 65000

/** Le journal des connexions réservées, partagé par tous les pas d'un run (un fichier, sous l'utilisateur e2e). */
export const JOURNAL_CONNEXIONS = process.env.E2E_JOURNAL_CONNEXIONS || join(tmpdir(), 'lms-e2e-connexions.json')

/**
 * Le délai (ms) avant qu'une connexion de plus tienne dans le budget : 0 s'il reste de la place ; sinon le temps que
 * la plus ancienne connexion à libérer sorte de la fenêtre.
 * @param {number[]} instants instants (ms) des connexions réservées
 * @param {number} maintenant
 * @param {{ budget: number, fenetreMs: number }} regle
 */
export function delaiAvantConnexion(instants, maintenant, { budget, fenetreMs }) {
  const recentes = instants.filter((t) => t > maintenant - fenetreMs).sort((a, b) => a - b)
  if (recentes.length < budget) return 0
  return Math.max(0, recentes[recentes.length - budget] + fenetreMs - maintenant)
}

function lireLeJournal(journal) {
  try {
    const lu = JSON.parse(readFileSync(journal, 'utf8'))
    return Array.isArray(lu) ? lu.filter((t) => Number.isFinite(t)) : []
  } catch {
    return [] // absent ou illisible : il repart de zéro, il ne bloque jamais un parcours
  }
}

const pause = (ms) => new Promise((r) => { setTimeout(r, ms) })

/**
 * Réserve une connexion : attend s'il le faut, puis l'inscrit au journal. Rend l'attente (ms).
 * @param {{ journal?: string, horloge?: () => number, dormir?: (ms: number) => Promise<void>,
 *   budget?: number, fenetreMs?: number }} [options]
 */
export async function reserverUneConnexion({
  journal = JOURNAL_CONNEXIONS, horloge = Date.now, dormir = pause,
  budget = BUDGET_CONNEXIONS, fenetreMs = FENETRE_CONNEXIONS_MS,
} = {}) {
  const regle = { budget, fenetreMs }
  let attente = 0
  for (let delai = delaiAvantConnexion(lireLeJournal(journal), horloge(), regle); delai > 0;
    delai = delaiAvantConnexion(lireLeJournal(journal), horloge(), regle)) {
    await dormir(delai)
    attente += delai
  }
  const maintenant = horloge()
  const gardees = lireLeJournal(journal).filter((t) => t > maintenant - fenetreMs)
  mkdirSync(dirname(journal), { recursive: true })
  writeFileSync(journal, JSON.stringify([...gardees, maintenant]))
  return attente
}

/**
 * @param {{ resterConnecte?: boolean }} [options] #956 : coche « Rester connecté » (décochée par défaut, comme l'écran)
 * @returns {Promise<{ connecte: boolean, alerte: string }>} l'alerte affichée quand la connexion échoue
 */
export async function connecter(page, base, email, motDePasse, { resterConnecte = false } = {}) {
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' })
  await page.fill('#username', email)
  await page.fill('#password', motDePasse)
  if (resterConnecte) await page.check('#rester-connecte')
  const attente = await reserverUneConnexion()
  if (attente > 0) console.log(`[connexion] ${Math.round(attente / 1000)} s d'attente : budget de connexions pris (#894)`)
  await page.click('button[type="submit"]')
  const connecte = await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 }).then(() => true, () => false)
  const alerte = connecte ? '' : (await page.locator('[role="alert"]').allInnerTexts()).join(' ').trim()
  return { connecte, alerte }
}

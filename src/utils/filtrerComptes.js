import { toId } from '@/utils/toId'

/**
 * La liste des comptes d'/admin/users, filtrée et triée — fonction PURE (extraite de useAdminUsers, garde des 300
 * lignes, #787). Rôle, classe, statut d'activation et recherche, puis le tri.
 *
 * #787 : le statut. `actif` et `en_attente` lisent `activation_en_attente` (#788) ; un statut NON MESURÉ (`null`,
 * « — » à l'écran) n'est retenu par aucun des deux : on ne range pas un compte dont on ignore l'état.
 */
export const STATUTS = Object.freeze({ TOUS: 'all', ACTIF: 'actif', EN_ATTENTE: 'en_attente' })

const STATUT_ATTENDU = Object.freeze({ [STATUTS.ACTIF]: false, [STATUTS.EN_ATTENTE]: true })

/**
 * @param {Array<object>} lignes
 * @param {{ role: string, classe: string|number, statut: string, recherche: string, champTri: string, croissant: boolean }} critere
 * @returns {Array<object>} une COPIE : la liste reçue (mémoïsée par un computed) n'est jamais triée en place
 */
export function filtrerComptes(lignes, { role, classe, statut, recherche, champTri, croissant }) {
  let result = lignes
  if (role !== 'all') result = result.filter((u) => u.role === role)
  // Étudiant = 1 classe, enseignant = N : test d'appartenance. Comparaison en CHAÎNE (ids KLASSCI number ou string
  // selon l'endpoint, cf. toId) : un `===` strict laisserait tomber l'enseignant en silence.
  if (classe !== 'all') {
    const cible = toId(classe)
    result = result.filter((u) => toId(u.classe_id) === cible || (u.classe_ids ?? []).some((id) => toId(id) === cible))
  }
  if (statut in STATUT_ATTENDU) result = result.filter((u) => u.activation_en_attente === STATUT_ATTENDU[statut])
  const q = recherche.trim().toLowerCase()
  if (q) {
    result = result.filter((u) => (u.name && u.name.toLowerCase().includes(q))
      || (u.email && u.email.toLowerCase().includes(q))
      || (u.matricule && String(u.matricule).toLowerCase().includes(q)))
  }
  return [...result].sort((a, b) => {
    const cmp = (a[champTri] || '').toString().toLowerCase().localeCompare((b[champTri] || '').toString().toLowerCase())
    return croissant ? cmp : -cmp
  })
}

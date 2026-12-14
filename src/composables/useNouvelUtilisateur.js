import { nextTick, ref } from 'vue'

/**
 * #787 — le panneau « Nouvel utilisateur » de la page des utilisateurs (AdminUsers).
 *
 * Le bouton ouvre le formulaire en panneau ; « Fermer » le replie et rend le focus au bouton. Le panneau reste ouvert
 * après une création : la réussite s'y lit (R3 de src/components/ui/README.md). Le compte créé est mis en évidence
 * dans la liste relue, apparié par COURRIEL : l'id rendu par `POST /users` est l'id LMS, alors que la ligne d'un
 * enseignant peut venir d'un autre espace d'id (ESPACES, adminUsersRows) ; le courriel, lui, est unique.
 *
 * @param {{ relire: (force: boolean) => Promise<unknown>|unknown, allerAuCourriel: (courriel: string) => void }} options
 */
export function useNouvelUtilisateur({ relire, allerAuCourriel }) {
  const panneauOuvert = ref(false)
  const boutonNouvel = ref(null)
  const courrielEnEvidence = ref('')

  async function fermerPanneau() {
    panneauOuvert.value = false
    await nextTick()
    boutonNouvel.value?.$el?.focus()
  }

  /** Après une création : relire la liste, puis montrer la page qui porte le compte. */
  async function apresCreation(compte) {
    courrielEnEvidence.value = String(compte?.email ?? '').trim().toLowerCase()
    await relire(true)
    if (courrielEnEvidence.value) allerAuCourriel(courrielEnEvidence.value)
  }

  return { panneauOuvert, boutonNouvel, courrielEnEvidence, fermerPanneau, apresCreation }
}

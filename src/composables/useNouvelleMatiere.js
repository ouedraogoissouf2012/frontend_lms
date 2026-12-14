import { nextTick, ref } from 'vue'

/**
 * #786 — le panneau « Nouvelle matière » de la page des matières (AdminMatieres).
 *
 * Le bouton ouvre le formulaire en panneau ; « Fermer » le replie et rend le focus au bouton. Le panneau reste ouvert
 * après une création : la réussite s'y lit (R3 de src/components/ui/README.md). La matière créée est mise en évidence
 * dans la liste relue : son id est celui que rend `POST /matieres`, le même que celui de `/admin/matieres`
 * (LocalInstitutionMatieresReader, `$matiere->id`).
 *
 * @param {{ relire: (sansCache: boolean) => unknown }} options la relecture de la liste
 */
export function useNouvelleMatiere({ relire }) {
  const panneauOuvert = ref(false)
  const boutonNouvelle = ref(null)
  const idEnEvidence = ref(null)

  async function fermerPanneau() {
    panneauOuvert.value = false
    await nextTick()
    boutonNouvelle.value?.$el?.focus()
  }

  function apresCreation(matiere) {
    idEnEvidence.value = null // FALSIFICATION D74 : la matiere creee n est plus mise en evidence
    relire(true)
  }

  return { panneauOuvert, boutonNouvelle, idEnEvidence, fermerPanneau, apresCreation }
}

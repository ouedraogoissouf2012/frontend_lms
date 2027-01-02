/**
 * #847 — le formulaire de /ouvrir-une-ecole (maquette « Proposition 2 ») : quand une erreur se montre, ce qui part au
 * serveur, une 422 rattachée à son champ, l'instantané de la demande envoyée. Le service est simulé ; le rendu réel
 * (clair, sombre, trois tailles) est mesuré par l'E2E e2e/parcours-ouvrir-une-ecole.mjs.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const submitSchoolRequest = vi.fn()
vi.mock('@/services/schoolRegistration', () => ({
  submitSchoolRequest: (...a) => submitSchoolRequest(...a),
}))

import { useDemandeEcole } from '@/composables/useDemandeEcole'
import { useSchoolRequest } from '@/composables/useSchoolRequest'

const SANS_FIN = 'Adresse incomplète : il manque la fin, par exemple « .ci » ou « .com ».'
const COURT = 'Décrivez-les en 10 caractères au moins.'

function remplir(d, valeurs) {
  for (const [cle, valeur] of Object.entries(valeurs)) d.modifier(cle, valeur)
}

const VALIDE = {
  nom_demandeur: 'Awa Koné',
  email_demandeur: 'direction@monecole.ci',
  nom_ecole: "Institut Supérieur d'Abidjan",
  usage_prevu: 'Licence informatique et BTS gestion, en ligne',
  type_etablissement: 'lycee_ou_college',
}

describe('#847 — useDemandeEcole : quand une erreur se montre', () => {
  beforeEach(() => {
    submitSchoolRequest.mockReset()
  })

  it('rien avant la sortie du champ ; l’erreur à la sortie ; corrigée en direct ensuite', () => {
    const d = useDemandeEcole()
    d.modifier('email_demandeur', 'direction@monecole')
    expect(d.erreurs.value.email_demandeur).toBeUndefined()
    d.quitter('email_demandeur')
    expect(d.erreurs.value.email_demandeur).toBe(SANS_FIN)
    d.modifier('email_demandeur', 'direction@monecole.ci')
    expect(d.erreurs.value.email_demandeur).toBeUndefined()
    expect(d.valides.value).toContain('email_demandeur')
  })

  it('un champ vide jamais quitté n’est ni en erreur ni marqué valide', () => {
    const d = useDemandeEcole()
    expect(d.erreurs.value).toEqual({})
    expect(d.valides.value).toEqual([])
  })

  it('un envoi refusé : aucun appel, toutes les erreurs se montrent, dans l’ordre des champs, puis en direct', async () => {
    const d = useDemandeEcole()
    remplir(d, { ...VALIDE, email_demandeur: 'direction@monecole', usage_prevu: 'Licence' })
    expect(await d.envoyer()).toBe('refuse')
    expect(submitSchoolRequest).not.toHaveBeenCalled()
    expect(d.envoiRefuse.value).toBe(true)
    expect(d.aCorriger.value.map((c) => c.cle)).toEqual(['email_demandeur', 'usage_prevu'])
    expect(d.erreurs.value).toEqual({ email_demandeur: SANS_FIN, usage_prevu: COURT })
    expect(d.valides.value).toEqual(['nom_demandeur', 'nom_ecole', 'type_etablissement'])
    d.modifier('usage_prevu', 'Licence informatique')
    expect(d.aCorriger.value.map((c) => c.cle)).toEqual(['email_demandeur'])
  })

  it('une erreur sur un champ facultatif ouvre la partie facultative', async () => {
    const d = useDemandeEcole()
    remplir(d, { ...VALIDE, telephone_demandeur: '1'.repeat(41) })
    expect(d.facultatifsOuverts.value).toBe(false)
    expect(await d.envoyer()).toBe('refuse')
    expect(d.facultatifsOuverts.value).toBe(true)
    expect(d.aCorriger.value.map((c) => c.cle)).toEqual(['telephone_demandeur'])
  })

  it('la partie facultative s’ouvre et se referme ; ses valeurs sont gardées', () => {
    const d = useDemandeEcole()
    d.basculerFacultatifs()
    expect(d.facultatifsOuverts.value).toBe(true)
    d.modifier('telephone_demandeur', '+225 07 00 00 00')
    d.basculerFacultatifs()
    expect(d.facultatifsOuverts.value).toBe(false)
    expect(d.valeurs.telephone_demandeur).toBe('+225 07 00 00 00')
  })
})

describe('#847 — useDemandeEcole : l’envoi', () => {
  beforeEach(() => {
    submitSchoolRequest.mockReset()
  })

  it('un envoi accepté : la charge exacte, puis l’instantané de la demande', async () => {
    submitSchoolRequest.mockResolvedValue({ data: { success: true } })
    const d = useDemandeEcole()
    remplir(d, { ...VALIDE, nom_demandeur: ' Awa Koné ', telephone_demandeur: '' })
    expect(await d.envoyer()).toBe('envoyee')
    expect(submitSchoolRequest).toHaveBeenCalledTimes(1)
    expect(submitSchoolRequest).toHaveBeenCalledWith(VALIDE)
    expect(d.envoyee.value).toEqual({ nom: 'Awa Koné', ecole: "Institut Supérieur d'Abidjan", email: 'direction@monecole.ci' })
  })

  it('une 422 : chaque message rattaché à son champ, la partie facultative ouverte ; une clé inconnue à part', async () => {
    submitSchoolRequest.mockRejectedValue({
      response: { status: 422 },
      userMessage: 'Ce numéro de téléphone est refusé. Interdit.',
      fieldErrors: { telephone_demandeur: ['Ce numéro de téléphone est refusé.'], statut: ['Interdit.'] },
    })
    const d = useDemandeEcole()
    remplir(d, { ...VALIDE, telephone_demandeur: '+225 07 00 00 00' })
    expect(await d.envoyer()).toBe('refuse')
    expect(d.erreurs.value).toEqual({ telephone_demandeur: 'Ce numéro de téléphone est refusé.' })
    expect(d.aCorriger.value.map((c) => c.cle)).toEqual(['telephone_demandeur'])
    expect(d.facultatifsOuverts.value).toBe(true)
    expect(d.erreurGenerale.value).toBe('Interdit.')
    expect(d.envoyee.value).toBeNull()
  })

  it('le message du serveur s’efface dès que le champ change ; la règle du client reprend', async () => {
    submitSchoolRequest.mockRejectedValue({ response: { status: 422 }, fieldErrors: { telephone_demandeur: ['Ce numéro de téléphone est refusé.'] } })
    const d = useDemandeEcole()
    remplir(d, { ...VALIDE, telephone_demandeur: '+225 07 00 00 00' })
    await d.envoyer()
    d.modifier('telephone_demandeur', '1'.repeat(41))
    expect(d.erreurs.value.telephone_demandeur).toBe('40 caractères au plus, indicatif compris.')
    d.modifier('telephone_demandeur', '+225 07 00 00 01')
    expect(d.erreurs.value.telephone_demandeur).toBeUndefined()
  })

  it('un autre échec : le message du front, aucun champ accusé, rien d’envoyé', async () => {
    submitSchoolRequest.mockRejectedValue({ response: { status: 503 }, userMessage: 'Le service est momentanément indisponible.' })
    const d = useDemandeEcole()
    remplir(d, VALIDE)
    expect(await d.envoyer()).toBe('echec')
    expect(d.erreurGenerale.value).toBe('Le service est momentanément indisponible.')
    expect(d.erreurs.value).toEqual({})
    expect(d.envoyee.value).toBeNull()
  })

  it('un nouvel envoi efface le message général précédent', async () => {
    submitSchoolRequest.mockRejectedValueOnce({ response: { status: 503 }, userMessage: 'Indisponible.' })
    submitSchoolRequest.mockResolvedValueOnce({ data: { success: true } })
    const d = useDemandeEcole()
    remplir(d, VALIDE)
    await d.envoyer()
    expect(await d.envoyer()).toBe('envoyee')
    expect(d.erreurGenerale.value).toBe('')
  })
})

describe('#847 — useSchoolRequest expose les erreurs de champ d’une 422', () => {
  beforeEach(() => {
    submitSchoolRequest.mockReset()
  })

  it('fieldErrors : celles posées par l’intercepteur ; null après un succès', async () => {
    submitSchoolRequest.mockRejectedValueOnce({ userMessage: 'x', fieldErrors: { nom_ecole: ['Trop long.'] } })
    submitSchoolRequest.mockResolvedValueOnce({})
    const api = useSchoolRequest()
    expect(await api.submit({})).toBe(false)
    expect(api.fieldErrors.value).toEqual({ nom_ecole: ['Trop long.'] })
    expect(await api.submit({})).toBe(true)
    expect(api.fieldErrors.value).toBeNull()
  })
})

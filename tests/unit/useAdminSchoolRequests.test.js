import { describe, expect, it, vi, beforeEach } from 'vitest'

const list = vi.fn()
const validate = vi.fn()
const refuse = vi.fn()
// #781 : le suivi de l'envoi relit les demandes validées ; aucun test ici ne le déclenche (pas d'envoi en file).
const traitees = vi.fn()
vi.mock('@/services/schoolRequests', () => ({
  schoolRequestsService: {
    list: (...a) => list(...a),
    traitees: (...a) => traitees(...a),
    validate: (...a) => validate(...a),
    refuse: (...a) => refuse(...a),
  },
}))

import { useAdminSchoolRequests } from '@/composables/useAdminSchoolRequests'
import { normalizeError } from '@/services/errorHandler'
import { ERROR_MESSAGES } from '@/constants/errorMessages'

describe('useAdminSchoolRequests (#393)', () => {
  beforeEach(() => {
    list.mockReset()
    validate.mockReset()
    refuse.mockReset()
    // Stockage RÉEL de jsdom, remis à zéro — convention du dépôt
    // (cf. tests/unit/authLogoutRevoke.test.js:37). Un espion sur `setItem`
    // ne verrait PAS une écriture par affectation directe ; le stockage réel
    // attrape les deux.
    sessionStorage.clear()
    localStorage.clear()
  })

  /** Ce qui a été écrit dans l'un ou l'autre stockage, tout mécanisme confondu. */
  const clesStockees = () => [
    ...Object.keys(sessionStorage),
    ...Object.keys(localStorage)
  ]

  it('extrait la file paginee', async () => {
    list.mockResolvedValue({
      data: [{ id: 1, nom_ecole: 'Atelier' }],
      meta: { current_page: 1, last_page: 2 },
    })
    const api = useAdminSchoolRequests()
    await api.load(1)
    expect(api.demandes.value).toHaveLength(1)
    expect(api.lastPage.value).toBe(2)
  })

  /**
   * Le titre de ce test promet « en mémoire SEULEMENT ». Jusqu'à #411 il ne
   * vérifiait que la première moitié — que le `ref` se remplit et se vide — et
   * restait donc vert si quelqu'un ajoutait un `localStorage.setItem('lien', …)`
   * pour « éviter de le perdre au rafraîchissement ». Une idée qui paraît
   * serviable, sur un secret affiché une seule fois et non réémissible.
   *
   * La seconde moitié est désormais gardée : aucune clé ne doit apparaître dans
   * l'un ou l'autre stockage. On compare les CLÉS et non un espion sur
   * `setItem`, car `sessionStorage.lien = …` échapperait à l'espion.
   */
  it('garde le lien en memoire seulement', async () => {
    validate.mockResolvedValue({
      data: { activation_url: 'https://lms.test/activer?t=abc' },
      message: 'École ouverte. Transmettez le lien d\'activation à son responsable : il ne sera plus affiché.',
    })
    const api = useAdminSchoolRequests()
    api.demandes.value = [{ id: 7 }]
    await api.valider(7, 'atelier')
    expect(api.lienActivation.value).toContain('/activer')
    expect(api.demandes.value).toHaveLength(0)

    expect(clesStockees()).toEqual([])

    api.fermerLien()
    expect(api.lienActivation.value).toBe('')
    expect(clesStockees()).toEqual([])
  })

  it('retire la demande refusee', async () => {
    refuse.mockResolvedValue({ message: 'Demande refusée.' })
    const api = useAdminSchoolRequests()
    api.demandes.value = [{ id: 7 }]
    await api.refuser(7, 'Dossier incomplet pour ouvrir.')
    expect(api.demandes.value).toHaveLength(0)
  })
})

// Revue #441 (B2) : le catalogue `conflict` sert TOUS les 409. Ici rien n'est rechargé :
// le message ne doit donc pas prétendre que la liste a été actualisée.
describe('useAdminSchoolRequests — 409 (revue #441)', () => {
  beforeEach(() => { validate.mockReset() })

  it('un 409 « déjà tranchée » donne le message neutre, sans mention d’actualisation', async () => {
    const err = Object.assign(new Error('HTTP 409'), { response: { status: 409, data: { success: false, message: 'Demande déjà tranchée.' } } })
    err.userMessage = normalizeError(err).userMessage
    validate.mockRejectedValue(err)
    const api = useAdminSchoolRequests()
    api.demandes.value = [{ id: 7 }]
    await api.valider(7, 'atelier')
    // #781 (R2) : l'échec d'une validation se dit dans SA carte, plus dans le bandeau de la page.
    expect(api.erreursValidation.value.general).toBe(ERROR_MESSAGES.conflict)
    expect(api.erreursValidation.value.general).not.toMatch(/actualis/i)
    expect(api.error.value).toBe('')
  })

  // C43 : le texte du FRONT, jamais celui du serveur (D0). #781 : l'écran tire ses textes des champs STRUCTURÉS de la
  // réponse (utils/envoiDuLien) ; le message du serveur n'est gardé nulle part.
  it('la validation garde les champs structurés, jamais le texte du serveur', async () => {
    validate.mockResolvedValue({ data: { activation_url: 'https://lms.test/activer?t=abc' }, message: 'Texte serveur, jamais affiché' })
    const api = useAdminSchoolRequests()
    api.demandes.value = [{ id: 7, nom_ecole: 'Atelier', nom_demandeur: 'Awa', email_demandeur: 'awa@test.com' }]
    await api.valider(7, 'atelier')
    expect(api.validation.value).toEqual({
      id: 7,
      ecole: 'Atelier',
      adresse: null,
      envoi: { etat: null, le: null },
      demandeur: { nom: 'Awa', email: 'awa@test.com' },
    })
    expect(JSON.stringify(api.validation.value)).not.toContain('Texte serveur')
  })
})

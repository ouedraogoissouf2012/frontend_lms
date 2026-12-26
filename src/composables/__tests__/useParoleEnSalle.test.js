/**
 * #897 — « Donner la parole », réservé au modérateur pendant l'enregistrement.
 *
 * Le bouton n'existe qu'à côté des apprenants de `apprenants_pouvant_parler` (servis par le statut, lms_backend#1924).
 * Le geste appelle `POST …/recording/intervenants {user_id}` (lms_backend#1922) : 201 ou 200, la parole est consignée et
 * le modérateur est guidé vers le micro de la salle ; 409 et 422, le motif est dit à côté du bouton, en français.
 *
 * LIMITE DÉCLARÉE (lms_backend#1925) : le LMS ne relie pas encore un compte à un participant Jitsi ; le micro s'active à
 * la main dans la liste des participants de la salle.
 */
import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useParoleEnSalle } from '@/composables/useParoleEnSalle'

const APPRENANTS = [
  { user_id: 7, nom: 'Awa Koné', captation: true, diffusion: true, peut_parler: true, a_eu_la_parole: false },
  { user_id: 8, nom: 'Ben Traoré', captation: true, diffusion: false, peut_parler: false, a_eu_la_parole: false },
]

function refus(statut, reason) {
  return Object.assign(new Error(`HTTP ${statut}`), { response: { status: statut, data: { success: false, reason } } })
}

function monter({ pouvantParler = [7], donner = vi.fn().mockResolvedValue({ success: true }), salle } = {}) {
  const service = {
    getIntervenantsVisio: vi.fn().mockResolvedValue({ success: true, data: { apprenants: APPRENANTS } }),
    donnerLaParole: donner,
  }
  const parole = useParoleEnSalle({ getSeanceId: () => 349, pouvantParler: ref(pouvantParler), service, salle })
  return { parole, service }
}

describe('useParoleEnSalle — la liste (#897)', () => {
  it('lit les apprenants présents ; seuls ceux qui peuvent parler ont le geste', async () => {
    const { parole, service } = monter()

    await parole.charger()

    expect(service.getIntervenantsVisio).toHaveBeenCalledWith(349)
    expect(parole.lignes.value).toEqual([
      { userId: 7, nom: 'Awa Koné', peutParler: true },
      { userId: 8, nom: 'Ben Traoré', peutParler: false },
    ])
  })

  it('la liste du serveur fait foi, pas le drapeau de la ligne', async () => {
    const { parole } = monter({ pouvantParler: [] })

    await parole.charger()

    expect(parole.lignes.value.every((l) => l.peutParler === false)).toBe(true)
  })

  it('une lecture impossible laisse une liste vide, sans casser la salle', async () => {
    const { parole, service } = monter()
    service.getIntervenantsVisio.mockRejectedValue(new Error('réseau'))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(parole.charger()).resolves.toBeUndefined()
    expect(parole.lignes.value).toEqual([])
  })
})

describe('useParoleEnSalle — donner la parole (#897)', () => {
  it('envoie le compte de l’apprenant, puis guide vers le micro de la salle', async () => {
    const { parole, service } = monter()
    await parole.charger()

    await parole.donner(7)

    expect(service.donnerLaParole).toHaveBeenCalledWith(349, 7)
    expect(parole.etats.value[7]).toEqual({
      envoi: false,
      donnee: true,
      message: 'Parole donnée. Activez son micro dans la liste des participants de la salle.',
      refus: false,
    })
  })

  it('aucun envoi pour un apprenant hors de la liste du serveur', async () => {
    const { parole, service } = monter()
    await parole.charger()

    await parole.donner(8)

    expect(service.donnerLaParole).not.toHaveBeenCalled()
  })

  it('un double clic n’envoie qu’une demande', async () => {
    let tenir
    const donner = vi.fn(() => new Promise((r) => { tenir = r }))
    const { parole } = monter({ donner })
    await parole.charger()

    const premier = parole.donner(7)
    await parole.donner(7)
    tenir({ success: true })
    await premier

    expect(donner).toHaveBeenCalledTimes(1)
  })

  it.each([
    [422, 'captation_absente', "Cet apprenant n'a pas accordé la Captation : il ne peut pas recevoir la parole."],
    [422, 'diffusion_absente', "Cet apprenant n'a pas accordé la Diffusion : il ne peut pas recevoir la parole."],
    [422, 'hors_de_la_visio', "Cet apprenant n'est plus dans la salle."],
    [409, 'aucun_enregistrement_en_cours', "Aucun enregistrement n'est en cours."],
    [500, undefined, "La parole n'a pas pu être donnée."],
  ])('HTTP %i (%s) : le motif est dit à côté du bouton', async (statut, reason, message) => {
    const { parole } = monter({ donner: vi.fn().mockRejectedValue(refus(statut, reason)) })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await parole.charger()

    await parole.donner(7)

    expect(parole.etats.value[7]).toEqual({ envoi: false, donnee: false, message, refus: true })
  })
})

/**
 * #912 — après la parole consignée (201 ou 200), le client du modérateur ouvre le micro du bon participant : celui dont
 * l'identité (`userContext.id`, posée par `presence_identity` depuis le jeton, lms_backend#1925) porte le compte de
 * l'apprenant. `participants[].id` est l'identifiant JITSI, celui que vise `askToUnmute`. Introuvable, la phrase de
 * repli guide vers la liste des participants de la salle.
 */
describe('useParoleEnSalle — le micro de l’apprenant s’ouvre (#912)', () => {
  const MODERATEUR = { id: 'jitsi-local', userContext: { id: '3', name: 'Enseignant' } }
  const AWA = { id: 'jitsi-awa', userContext: { id: '7', name: 'Awa Koné' } }
  const BEN = { id: 'jitsi-ben', userContext: { id: '8', name: 'Ben Traoré' } }
  const DEMANDE = "Parole donnée. La salle lui demande d'ouvrir son micro."
  const REPLI = 'Parole donnée. Activez son micro dans la liste des participants de la salle.'

  const salleAvec = (participants) => ({
    participants: vi.fn().mockResolvedValue(participants),
    executer: vi.fn(() => true),
  })

  it('le participant dont l’identité porte le compte reçoit askToUnmute, une seule fois', async () => {
    const salle = salleAvec([MODERATEUR, BEN, AWA])
    const { parole } = monter({ salle })
    await parole.charger()

    await parole.donner(7)

    expect(salle.executer).toHaveBeenCalledTimes(1)
    expect(salle.executer).toHaveBeenCalledWith('askToUnmute', 'jitsi-awa')
    expect(parole.etats.value[7]).toEqual({ envoi: false, donnee: true, message: DEMANDE, refus: false })
  })

  it('l’identifiant Jitsi n’est pas le compte : seul userContext.id relie le participant', async () => {
    const salle = salleAvec([{ id: '7', userContext: { id: '99' } }])
    const { parole } = monter({ salle })
    await parole.charger()

    await parole.donner(7)

    expect(salle.executer).not.toHaveBeenCalled()
    expect(parole.etats.value[7].message).toBe(REPLI)
  })

  it('introuvable dans la salle : aucun ordre, la phrase de repli', async () => {
    const salle = salleAvec([MODERATEUR, BEN])
    const { parole } = monter({ salle })
    await parole.charger()

    await parole.donner(7)

    expect(salle.executer).not.toHaveBeenCalled()
    expect(parole.etats.value[7]).toEqual({ envoi: false, donnee: true, message: REPLI, refus: false })
  })

  it('la salle illisible : la parole reste donnée, avec la phrase de repli', async () => {
    const salle = { participants: vi.fn().mockRejectedValue(new Error('iframe')), executer: vi.fn(() => true) }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { parole } = monter({ salle })
    await parole.charger()

    await parole.donner(7)

    expect(salle.executer).not.toHaveBeenCalled()
    expect(parole.etats.value[7]).toEqual({ envoi: false, donnee: true, message: REPLI, refus: false })
  })

  it('la salle ne répond pas : la phrase de repli après le délai, jamais un bouton bloqué', async () => {
    vi.useFakeTimers()
    try {
      const salle = { participants: vi.fn(() => new Promise(() => {})), executer: vi.fn(() => true) }
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { parole } = monter({ salle })
      await parole.charger()

      const geste = parole.donner(7)
      await vi.advanceTimersByTimeAsync(5000)
      await geste

      expect(salle.executer).not.toHaveBeenCalled()
      expect(parole.etats.value[7]).toEqual({ envoi: false, donnee: true, message: REPLI, refus: false })
    } finally {
      vi.useRealTimers()
    }
  })

  it('un ordre qui ne part pas (salle démontée) : la phrase de repli', async () => {
    const salle = { participants: vi.fn().mockResolvedValue([AWA]), executer: vi.fn(() => false) }
    const { parole } = monter({ salle })
    await parole.charger()

    await parole.donner(7)

    expect(parole.etats.value[7].message).toBe(REPLI)
  })

  it('un refus du serveur : la salle n’est ni lue ni commandée', async () => {
    const salle = salleAvec([AWA])
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { parole } = monter({ salle, donner: vi.fn().mockRejectedValue(refus(422, 'diffusion_absente')) })
    await parole.charger()

    await parole.donner(7)

    expect(salle.participants).not.toHaveBeenCalled()
    expect(salle.executer).not.toHaveBeenCalled()
    expect(parole.etats.value[7].refus).toBe(true)
  })
})

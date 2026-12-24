/**
 * #897 — les consignes de captation, appliquées par l'écran du MODÉRATEUR pendant l'enregistrement.
 *
 * Le serveur sert `data.politique.pendant_l_enregistrement` (lms_backend#1924, lu dans `config/visio.php`) ; ce
 * composable les traduit en commandes de l'IFrame API, et rien d'autre : aucune valeur en dur. À l'arrêt, il défait
 * exactement ce qu'il a appliqué.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useConsignesDeCaptation } from '@/composables/useConsignesDeCaptation'

const TOUTES = Object.freeze({
  couper_micros_apprenants: true,
  couper_cameras_apprenants: true,
  enregistreur_suit_l_enseignant: true,
})

function statut(consignes = TOUTES, pouvantParler = [7, 9]) {
  return {
    success: true,
    data: {
      recording: { status: 'recording' },
      politique: {
        capture_teacher_view: true,
        capture_screen_share: true,
        capture_learner_tiles: !consignes.couper_cameras_apprenants,
        capture_learner_audio: !consignes.couper_micros_apprenants,
        pendant_l_enregistrement: consignes,
      },
      apprenants_pouvant_parler: pouvantParler,
    },
  }
}

function monter({ moderateur = true, reponse = statut(), seanceId = 349 } = {}) {
  const executer = vi.fn(() => true)
  const service = { getVisioRecording: vi.fn().mockResolvedValue(reponse) }
  const consignes = useConsignesDeCaptation({
    executer,
    getSeanceId: () => seanceId,
    estModerateur: () => moderateur,
    service,
  })
  return { consignes, executer, service }
}

beforeEach(() => { vi.restoreAllMocks() })

describe('useConsignesDeCaptation — le démarrage (#897)', () => {
  it('le modérateur applique les trois consignes servies, dans cet ordre', async () => {
    const { consignes, executer, service } = monter()

    await consignes.surStatut({ on: true })

    expect(service.getVisioRecording).toHaveBeenCalledWith(349)
    expect(executer.mock.calls).toEqual([
      ['toggleModeration', true, 'audio'],
      ['toggleModeration', true, 'video'],
      ['setFollowMe', true, true],
    ])
  })

  it('une consigne à faux ne déclenche aucun appel', async () => {
    const { consignes, executer } = monter({
      reponse: statut({ couper_micros_apprenants: true, couper_cameras_apprenants: false, enregistreur_suit_l_enseignant: false }),
    })

    await consignes.surStatut({ on: true })

    expect(executer.mock.calls).toEqual([['toggleModeration', true, 'audio']])
  })

  it('rien en dur : toutes les consignes à faux, aucun appel', async () => {
    const { consignes, executer } = monter({
      reponse: statut({ couper_micros_apprenants: false, couper_cameras_apprenants: false, enregistreur_suit_l_enseignant: false }),
    })

    await consignes.surStatut({ on: true })

    expect(executer).not.toHaveBeenCalled()
  })

  it('un participant qui n’est pas modérateur ne lit rien et n’envoie rien', async () => {
    const { consignes, executer, service } = monter({ moderateur: false })

    await consignes.surStatut({ on: true })

    expect(service.getVisioRecording).not.toHaveBeenCalled()
    expect(executer).not.toHaveBeenCalled()
    expect(consignes.actives.value).toBe(false)
  })

  it('un événement répété n’envoie rien en double', async () => {
    const { consignes, executer, service } = monter()

    await consignes.surStatut({ on: true })
    await consignes.surStatut({ on: true })

    expect(service.getVisioRecording).toHaveBeenCalledTimes(1)
    expect(executer).toHaveBeenCalledTimes(3)
  })

  it('un échec de lecture ne casse pas la salle et n’envoie aucun ordre', async () => {
    const { consignes, executer, service } = monter()
    service.getVisioRecording.mockRejectedValue(new Error('réseau'))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(consignes.surStatut({ on: true })).resolves.toBeUndefined()

    expect(executer).not.toHaveBeenCalled()
    expect(consignes.actives.value).toBe(false)
  })

  it('sans séance, rien n’est lu', async () => {
    const { consignes, service } = monter({ seanceId: null })

    await consignes.surStatut({ on: true })

    expect(service.getVisioRecording).not.toHaveBeenCalled()
  })

  it('une charge sans `on` booléen est ignorée', async () => {
    const { consignes, service } = monter()

    await consignes.surStatut({ error: 'busy' })

    expect(service.getVisioRecording).not.toHaveBeenCalled()
  })
})

describe('useConsignesDeCaptation — l’arrêt (#897)', () => {
  it('défait exactement ce qui a été appliqué, et rien d’autre', async () => {
    const { consignes, executer } = monter({
      reponse: statut({ couper_micros_apprenants: true, couper_cameras_apprenants: false, enregistreur_suit_l_enseignant: true }),
    })

    await consignes.surStatut({ on: true })
    executer.mockClear()
    await consignes.surStatut({ on: false })

    expect(executer.mock.calls).toEqual([
      ['toggleModeration', false, 'audio'],
      ['setFollowMe', false, true],
    ])
  })

  it('un arrêt sans démarrage observé ne défait rien', async () => {
    const { consignes, executer } = monter()

    await consignes.surStatut({ on: false })

    expect(executer).not.toHaveBeenCalled()
  })

  it('après l’arrêt, ni phrases ni liste', async () => {
    const { consignes } = monter()

    await consignes.surStatut({ on: true })
    await consignes.surStatut({ on: false })

    expect(consignes.actives.value).toBe(false)
    expect(consignes.phrases.value).toEqual([])
    expect(consignes.apprenantsPouvantParler.value).toEqual([])
  })
})

describe('useConsignesDeCaptation — ce que le modérateur lit dans la salle (#897)', () => {
  it('les phrases suivent les consignes servies', async () => {
    const { consignes } = monter()

    await consignes.surStatut({ on: true })

    expect(consignes.actives.value).toBe(true)
    expect(consignes.phrases.value).toEqual([
      "Micros et caméras des apprenants coupés pendant l'enregistrement.",
      "L'enregistrement suit votre vue et votre partage d'écran.",
    ])
    expect(consignes.apprenantsPouvantParler.value).toEqual([7, 9])
  })

  it('micros seuls, puis caméras seules', async () => {
    const micros = monter({
      reponse: statut({ couper_micros_apprenants: true, couper_cameras_apprenants: false, enregistreur_suit_l_enseignant: false }),
    })
    await micros.consignes.surStatut({ on: true })
    expect(micros.consignes.phrases.value).toEqual(["Micros des apprenants coupés pendant l'enregistrement."])

    const cameras = monter({
      reponse: statut({ couper_micros_apprenants: false, couper_cameras_apprenants: true, enregistreur_suit_l_enseignant: false }),
    })
    await cameras.consignes.surStatut({ on: true })
    expect(cameras.consignes.phrases.value).toEqual(["Caméras des apprenants coupées pendant l'enregistrement."])
  })

  it('une liste absente (lecteur non modérateur côté serveur) vaut une liste vide', async () => {
    const { consignes } = monter({ reponse: statut(TOUTES, null) })

    await consignes.surStatut({ on: true })

    expect(consignes.apprenantsPouvantParler.value).toEqual([])
  })
})

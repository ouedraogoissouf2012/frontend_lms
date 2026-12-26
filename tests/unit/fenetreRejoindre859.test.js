/**
 * #859 (découverte du test 2) — la fenêtre « Rejoindre le cours » (VisioJoinChoice + VisioConsentFields).
 *
 * 1. Textes en français correct dans TOUS les modes (accents, élision, espace insécable avant « % » et « : »).
 * 2. Un bloc de consentement propre au rôle : l'enseignant (seul rôle qui enregistre) lit le sien ; tout autre
 *    participant (apprenant, coordinateur, admin) lit le bloc du participant.
 * 3. Seules des phrases adossées au serveur (ARRÊT 1, faits F1 à F8) : la portée du choix, qui enregistre, ce que fait
 *    la case Captation de l'enseignant, où va la vidéo, qui la revoit, sans téléchargement, 365 jours, le bandeau.
 * 4. Les phrases sans fondement ont disparu (micros et vignettes « non captés », « vous n'êtes pas capté », portée
 *    « cette séance » / « cet enregistrement »).
 * 5. #897 : les règles livrées par lms_backend#1917 (Diffusion, Réutilisation, apprenant entendu) donnent une phrase de
 *    conséquence à chaque case de l'enseignant et de l'apprenant. lms_backend#1926 : la case Captation de la gestion
 *    décide de son rôle dans la salle ; la phrase validée le lui dit.
 * 6. Les guillemets français portent une espace insécable de chaque côté.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import VisioJoinChoice from '@/components/visio/VisioJoinChoice.vue'
import { resetVisioConsentForTests } from '@/composables/useVisioConsent'
import lms from '@/services/lms'

const h = vi.hoisted(() => ({ auth: { token: 'jeton', currentUser: { role: 'enseignant' } } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/services/cache', () => ({ cacheKey: (n) => `${n}_test` }))
vi.mock('@/services/lms', () => ({
  default: { saveVisioConsent: vi.fn().mockResolvedValue({ success: true }), getVisioConsent: vi.fn() },
}))

const NBSP = ' '
// Les blancs ordinaires seuls : l'espace insécable des guillemets (#897) doit survivre à la comparaison.
const propre = (t) => String(t).replace(/[ \t\r\n]+/g, ' ').trim()

// Les guillemets français portent une espace insécable de chaque côté (#897).
const G = (texte) => `«${NBSP}${texte}${NBSP}»`
const BOUTON = `Vous seul pouvez lancer l'enregistrement de vos séances, avec le bouton ${G('Enregistrer le cours')} de la salle.`
const BANDEAU = `Un bandeau ${G('Enregistrement en cours')} l'indique alors dans la salle.`
const VIDEO_ENSEIGNANT = "La vidéo est ajoutée à votre leçon de cette matière pour cette classe, si vous en avez une seule. "
  + "Vous, les coordinateurs et les administrateurs de l'établissement la revoyez toujours, sans la télécharger. "
  + "Les apprenants de la classe ne la revoient que si vous avez accordé la Diffusion, une fois la leçon publiée. "
  + "Elle est supprimée 365 jours après la fin de l'enregistrement."
const CAPTATION_ENSEIGNANT = "Si vous cochez cette case, vous pourrez lancer l'enregistrement de vos séances. "
  + "Sans elle, l'enregistrement est refusé."
const DIFFUSION_ENSEIGNANT = 'Si vous cochez cette case, les apprenants de la classe revoient vos enregistrements. '
  + 'Sans elle, ils ne les voient pas. Si vous la retirez plus tard, ils ne les voient plus.'
const REUTILISATION_ENSEIGNANT = 'Si vous cochez cette case, les apprenants arrivés dans la classe après le cours '
  + "revoient aussi l'enregistrement. Sans elle, seuls les apprenants inscrits le jour du cours le revoient."
const SEUL_L_ENSEIGNANT = "Seul l'enseignant de la séance peut lancer un enregistrement."
const VIDEO_PARTICIPANT = "S'il enregistre, la vidéo est ajoutée à la leçon du cours. L'enseignant, les coordinateurs et "
  + "les administrateurs de l'établissement peuvent la revoir, sans la télécharger. Les apprenants de la classe ne la "
  + "revoient que si l'enseignant a accordé la Diffusion, une fois la leçon publiée. Elle est supprimée 365 jours après "
  + "la fin de l'enregistrement."
const CAPTATION_APPRENANT = "Si vous cochez cette case et la Diffusion, l'enseignant peut vous donner la parole pendant un "
  + "enregistrement, et votre voix y est alors enregistrée. Sans l'une des deux, il ne peut pas vous la donner."
const DIFFUSION_APPRENANT = 'Si vous avez parlé pendant un enregistrement, retirer cette case le masque aussitôt aux '
  + 'apprenants de la classe.'
const REUTILISATION_APPRENANT = "Si vous avez parlé pendant un enregistrement, sans cette case il n'est pas montré aux "
  + 'apprenants arrivés dans la classe après le cours.'
const RETRAIT_PARAMETRES = "Votre choix vaut pour toutes vos séances, jusqu'à ce que vous le retiriez dans Paramètres."
const RETRAIT_ICI = "Votre choix vaut pour toutes vos séances, jusqu'à ce que vous le modifiiez ici."

const CASES = {
  Captation: "Être inclus dans l'enregistrement de vos séances.",
  'Diffusion au groupe': 'Autoriser la diffusion des enregistrements de vos séances aux participants du cours.',
  Réutilisation: 'Autoriser la réutilisation des enregistrements de vos séances sur une autre session.',
}

function monter(role) {
  h.auth.currentUser = { role }
  return mount(VisioJoinChoice, { global: { stubs: { BaseButton: { template: '<button><slot /></button>' } } } })
}
const blocDe = (w) => propre(w.find('.consent').text())
/**
 * Le texte d'une case : ses morceaux (libellé, détail, conséquence éventuelle) joints par une espace. `text()` de
 * Vue Test Utils colle les éléments voisins sans espace (« CaptationÊtre inclus… »).
 */
const caseDe = (w, libelle) => {
  const li = w.findAll('.consent li').find((l) => l.text().includes(libelle))
  return { text: () => li.findAll('.consent__item > span > span').map((s) => propre(s.text())).join(' ') }
}

beforeEach(() => {
  localStorage.clear()
  resetVisioConsentForTests()
})

describe('#859 — les modes en français correct', () => {
  it('noms et détails des trois modes, avec leurs accents et l’élision', () => {
    const t = propre(monter('etudiant').text())
    expect(t).toContain('Audio seul')
    expect(t).toContain('Aucune vidéo reçue ni envoyée. Le moins coûteux, et le plus sûr en cas de coupure.')
    expect(t).toContain('Économie de données')
    expect(t).toContain("Un seul flux vidéo reçu, celui de la personne qui parle ou de l'écran partagé.")
    expect(t).toContain('Vidéo complète')
    expect(t).toContain('Votre caméra est active et vous recevez plusieurs flux.')
  })

  it('le coût : « 0 Mo/h » pour l’audio, et « N % d’une enveloppe de 2 Go » avec l’espace insécable', () => {
    const couts = monter('etudiant').findAll('.mode-choix__cout').map((c) => c.text())
    expect(couts[0]).toBe(`Aucune vidéo${NBSP}: 0 Mo/h`)
    for (const c of couts.slice(1)) expect(c).toMatch(new RegExp(`^environ \\d+ Mo par heure — \\d+${NBSP}% d'une enveloppe de 2 Go$`))
  })
})

describe('#859 — l’enseignant lit SON bloc', () => {
  it('qui enregistre, le bandeau, où va la vidéo, qui la revoit, combien de temps, la portée', () => {
    const t = blocDe(monter('enseignant'))
    expect(t).toContain('Enregistrement de la séance')
    for (const p of [BOUTON, BANDEAU, VIDEO_ENSEIGNANT, RETRAIT_PARAMETRES]) expect(t).toContain(p)
  })

  it('la case Captation dit ce qu’elle fait (F3), sous la case elle-même', () => {
    const li = caseDe(monter('enseignant'), 'Captation')
    expect(propre(li.text())).toBe(`Captation ${CASES.Captation} ${CAPTATION_ENSEIGNANT}`)
  })

  it('#897 : Diffusion et Réutilisation disent ce qu’elles font (lms#1920, lms#1921)', () => {
    const w = monter('enseignant')
    expect(propre(caseDe(w, 'Diffusion au groupe').text()))
      .toBe(`Diffusion au groupe ${CASES['Diffusion au groupe']} ${DIFFUSION_ENSEIGNANT}`)
    expect(propre(caseDe(w, 'Réutilisation').text())).toBe(`Réutilisation ${CASES.Réutilisation} ${REUTILISATION_ENSEIGNANT}`)
  })

  it('le bloc du participant ne lui est pas montré', () => {
    const t = blocDe(monter('enseignant'))
    expect(t).not.toContain(SEUL_L_ENSEIGNANT)
    expect(t).not.toContain("S'il enregistre")
  })
})

describe('#897 — l’apprenant lit SON bloc', () => {
  it('qui enregistre, le bandeau, où, qui la revoit et à quelle condition, combien de temps', () => {
    const t = blocDe(monter('etudiant'))
    expect(t).toContain('Enregistrement de la séance')
    for (const p of [SEUL_L_ENSEIGNANT, BANDEAU, VIDEO_PARTICIPANT, RETRAIT_PARAMETRES]) expect(t).toContain(p)
    expect(t).not.toContain('Vous seul pouvez')
  })

  it('chaque case dit ce qu’elle fait pour lui (lms#1922)', () => {
    const w = monter('etudiant')
    expect(propre(caseDe(w, 'Captation').text())).toBe(`Captation ${CASES.Captation} ${CAPTATION_APPRENANT}`)
    expect(propre(caseDe(w, 'Diffusion au groupe').text()))
      .toBe(`Diffusion au groupe ${CASES['Diffusion au groupe']} ${DIFFUSION_APPRENANT}`)
    expect(propre(caseDe(w, 'Réutilisation').text())).toBe(`Réutilisation ${CASES.Réutilisation} ${REUTILISATION_APPRENANT}`)
  })

  it('aucune phrase propre à l’enseignant', () => {
    const t = blocDe(monter('etudiant'))
    for (const p of [CAPTATION_ENSEIGNANT, DIFFUSION_ENSEIGNANT, REUTILISATION_ENSEIGNANT]) expect(t).not.toContain(p)
  })
})

// lms_backend#1926 : la phrase validée par la superviseure, sous la case Captation de la gestion.
const CAPTATION_GESTION = "Sans la Captation, votre micro est coupé pendant l'enregistrement et vous ne pouvez pas modérer la salle."

describe('#897, lms_backend#1926 — la gestion (coordinateur, admin) lit son bloc ; la Captation décide de son rôle', () => {
  it.each(['coordinateur', 'admin'])('%s : qui enregistre, le bandeau, où, qui la revoit, combien de temps', (role) => {
    const t = blocDe(monter(role))
    expect(t).toContain('Enregistrement de la séance')
    for (const p of [SEUL_L_ENSEIGNANT, BANDEAU, VIDEO_PARTICIPANT]) expect(t).toContain(p)
    expect(t).not.toContain('Vous seul pouvez')
  })

  it.each(['coordinateur', 'admin'])('%s : la Captation dit sa conséquence, Diffusion et Réutilisation leur libellé seul', (role) => {
    const w = monter(role)
    expect(propre(caseDe(w, 'Captation').text())).toBe(`Captation ${CASES.Captation} ${CAPTATION_GESTION}`)
    for (const libelle of ['Diffusion au groupe', 'Réutilisation']) {
      expect(propre(caseDe(w, libelle).text())).toBe(`${libelle} ${CASES[libelle]}`)
    }
    expect(blocDe(w)).not.toContain('Si vous')
  })

  it('la phrase de la gestion n’est montrée ni à l’enseignant ni à l’apprenant', () => {
    for (const role of ['enseignant', 'etudiant']) expect(blocDe(monter(role))).not.toContain(CAPTATION_GESTION)
  })

  it('#899 : l’apprenant, le coordinateur et l’admin retirent leur choix dans Paramètres, plus « ici »', () => {
    for (const role of ['etudiant', 'coordinateur', 'admin']) {
      const t = blocDe(monter(role))
      expect(t).toContain(RETRAIT_PARAMETRES)
      expect(t).not.toContain(RETRAIT_ICI)
    }
  })
})

describe('#859 — les phrases sans fondement ont disparu, pour tous les rôles', () => {
  it.each(['enseignant', 'etudiant', 'coordinateur', 'admin'])('%s', (role) => {
    const t = blocDe(monter(role))
    for (const p of ['micros', 'vignettes', 'pas capté', 'Refuser est un choix normal', 'cette séance', 'cet enregistrement']) {
      expect(t, p).not.toContain(p)
    }
  })
})

describe('#859 — les cases restent les mêmes', () => {
  it('trois cases, dans l’ordre, et cocher dépose toujours le choix complet', async () => {
    const w = monter('etudiant')
    const cases = w.findAll('.consent input[type="checkbox"]')
    expect(cases).toHaveLength(3)
    await cases[0].setValue(true)
    expect(lms.saveVisioConsent).toHaveBeenLastCalledWith({ captation: true, diffusion: false, reutilisation: false })
  })
})

describe('#859 — blocDeConsentement (le choix du bloc)', () => {
  it('l’enseignant reçoit son bloc, l’apprenant le sien (#897), la gestion le sien (#1926) ; un rôle inconnu ou absent, celui du participant', async () => {
    const { blocDeConsentement } = await import('@/utils/consentementVisio')
    expect(blocDeConsentement({ role: 'enseignant' }).nom).toBe('enseignant')
    expect(blocDeConsentement({ role: 'etudiant' }).nom).toBe('apprenant')
    for (const u of [{ role: 'coordinateur' }, { role: 'admin' }]) expect(blocDeConsentement(u).nom).toBe('gestion')
    for (const u of [{ role: 'inconnu' }, null]) expect(blocDeConsentement(u).nom).toBe('participant')
    expect(blocDeConsentement(null).portee).toBe(RETRAIT_ICI)
  })
})

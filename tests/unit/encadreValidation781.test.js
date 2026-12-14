/**
 * #781 — après « Valider », l'écran dit si le lien est parti et à qui (remarque n° 4 du test de bout en bout du 12/12 :
 * « Le courriel est parti, mais sur l'écran admin je ne sais pas trop où j'en suis. Supprimer toute idée
 * d'ambiguïté. »).
 *
 * Mesuré sur origin/dev 6c5ec3e4 : le composable écrit un message FIGÉ (« Transmettez le lien ») et ignore
 * `activation_envoyee_a` et `activation_envoi` que la validation renvoie (lms#1620, lms#1882) ; l'encadré crie en rouge
 * « Copiez-le maintenant » et suppose une transmission à la main.
 *
 * Ce que ces tests tiennent (ARRÊT 1 validé) :
 * - D1 : l'encadré dit l'école ouverte, puis l'état RÉEL de l'envoi et l'adresse ; le lien n'est que de secours quand
 *   un courriel part ;
 * - D2 : un envoi « en file » est relu à +5, +10, +20 et +40 s, puis « Actualiser l'état » ;
 * - D4 : « Terminer » quand un courriel part, « J'ai transmis le lien » sinon ; le blocage expliqué sans jargon, sans
 *   « réémis » ;
 * - R3 : le focus va au titre de l'encadré ; l'état de l'envoi est dans une région `role="status"`.
 *
 * Ici, l'encadré de la page ; le composable est tenu par validationSansAmbiguite781.test.js. Le service est simulé ;
 * le composable, les composants et le gabarit sont les vrais.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'

vi.mock('@/composables/useToast', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }))
vi.mock('@/composables/useConfirm', () => ({ useConfirm: () => ({ confirm: vi.fn(async () => true) }) }))
const list = vi.fn()
const traitees = vi.fn()
const validate = vi.fn()
const refuse = vi.fn()
vi.mock('@/services/schoolRequests', () => ({
  schoolRequestsService: {
    list: (...a) => list(...a),
    traitees: (...a) => traitees(...a),
    validate: (...a) => validate(...a),
    refuse: (...a) => refuse(...a),
  },
}))

import AdminSchoolRequests from '@/views/admin/AdminSchoolRequests.vue'
import { LE, DATE, LIEN, demande, page, validee, pageValidees, monterLaPage, carte, bouton } from '../helpers/demandesOuverture781'

const ADRESSE = 'demandeur1@ecole.test'

beforeEach(() => {
  document.body.innerHTML = ''
  for (const f of [list, traitees, validate, refuse]) f.mockReset()
  traitees.mockResolvedValue(page([]))
})

afterEach(() => {
  vi.useRealTimers()
})

/** Seuls les minuteurs du suivi sont simulés : flushPromises garde setImmediate. */
const minuteursSimules = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

async function monter() {
  list.mockResolvedValue(page([demande(1), demande(2)]))
  return monterLaPage(AdminSchoolRequests)
}

async function valider(w, reponse) {
  validate.mockResolvedValue(reponse)
  await bouton(carte(w, 1), 'Valider').trigger('click')
  await flushPromises()
  return w.find('.lien-zone')
}

describe('#781 — l’encadré après « Valider » : aucune ambiguïté (D1, D4, R3)', () => {
  it('un courriel parti : l’école ouverte, l’adresse et l’heure ; le lien n’est que de secours ; « Terminer »', async () => {
    const w = await monter()
    const encadre = await valider(w, validee(ADRESSE, 'envoye', LE))
    const titre = encadre.find('.lien-titre')

    expect(titre.text()).toBe('École « Institut Horizon » ouverte.')
    expect(document.activeElement).toBe(titre.element)
    expect(encadre.find('[role="status"]').text())
      .toBe(`Lien d'activation envoyé par courriel à ${ADRESSE} le ${DATE}. S'il n'arrive pas, utilisez le lien de secours.`)
    expect(encadre.text()).toContain("Lien de secours, à transmettre seulement si le courriel n'arrive pas.")
    expect(encadre.find('input').element.value).toBe(LIEN)
    expect(bouton(encadre, 'Terminer')).toBeDefined()
    expect(bouton(encadre, "J'ai transmis le lien")).toBeUndefined()
    w.unmount()
  })

  it('l’alarme rouge disparaît, et rien ne dit plus que le lien « ne peut pas être réémis »', async () => {
    const w = await monter()
    const encadre = await valider(w, validee(ADRESSE, 'envoye', LE))

    expect(encadre.find('.lien-warn').exists()).toBe(false)
    expect(encadre.text()).not.toContain('Copiez-le maintenant')
    expect(w.text()).not.toMatch(/réémis/i)
    w.unmount()
  })

  it('le blocage des autres validations est expliqué sans jargon, et lu avec leur « Valider »', async () => {
    const w = await monter()
    await valider(w, validee(ADRESSE, 'envoye', LE))
    const valider2 = bouton(carte(w, 2), 'Valider')

    expect(valider2.attributes('aria-disabled')).toBe('true')
    expect(valider2.attributes('aria-describedby')).toBe('raison-validation')
    expect(w.find('#raison-validation').text())
      .toBe("Pour valider une autre demande, cliquez d'abord « Terminer » : le lien de secours ne sera plus affiché.")
    w.unmount()
  })

  it('sans canal de courriel : rien ne part, le lien est au premier plan, à transmettre au demandeur nommé', async () => {
    const w = await monter()
    const encadre = await valider(w, validee(null, null))

    expect(encadre.find('[role="status"]').text())
      .toBe("Aucun courriel n'est envoyé. Transmettez vous-même le lien ci-dessous à Demandeur 1 (demandeur1@ecole.test).")
    expect(encadre.text()).toContain("Lien d'activation, affiché une seule fois.")
    expect(encadre.text()).not.toContain('Lien de secours')
    expect(bouton(encadre, "J'ai transmis le lien")).toBeDefined()
    expect(bouton(encadre, 'Terminer')).toBeUndefined()
    w.unmount()
  })

  it('un échec d’envoi est visible, et le lien redevient la voie à suivre', async () => {
    const w = await monter()
    const encadre = await valider(w, validee(ADRESSE, 'echec', LE))

    expect(encadre.find('[role="status"]').text())
      .toBe(`L'envoi du courriel à ${ADRESSE} a échoué. Transmettez vous-même le lien ci-dessous à Demandeur 1.`)
    expect(bouton(encadre, "J'ai transmis le lien")).toBeDefined()
    w.unmount()
  })

  it('« Terminer » ferme l’encadré et rend le focus au titre de la page', async () => {
    const w = await monter()
    const encadre = await valider(w, validee(ADRESSE, 'envoye', LE))
    await bouton(encadre, 'Terminer').trigger('click')
    await flushPromises()

    expect(w.find('.lien-zone input').exists()).toBe(false)
    expect(document.activeElement).toBe(w.find('h1').element)
    expect(bouton(carte(w, 2), 'Valider').attributes('aria-disabled')).toBe('false')
    w.unmount()
  })

  it('« en file » devient « envoyé » sous les yeux, dans la région de statut', async () => {
    let etatServeur = 'en_file'
    traitees.mockImplementation(async (statut) => (statut === 'validee'
      ? pageValidees(etatServeur, etatServeur === 'envoye' ? LE : null)
      : page([])))
    const w = await monter()
    minuteursSimules()
    const encadre = await valider(w, validee(ADRESSE, 'en_file'))

    expect(encadre.find('[role="status"]').text()).toBe(`Lien d'activation en cours d'envoi par courriel à ${ADRESSE}.`)
    etatServeur = 'envoye'
    await vi.advanceTimersByTimeAsync(5000)
    await flushPromises()
    expect(w.find('.lien-zone [role="status"]').text())
      .toBe(`Lien d'activation envoyé par courriel à ${ADRESSE} le ${DATE}. S'il n'arrive pas, utilisez le lien de secours.`)
    w.unmount()
  })

  it('toujours en file après +40 s : l’encadré le dit et propose « Actualiser l’état »', async () => {
    traitees.mockImplementation(async (statut) => (statut === 'validee'
      ? pageValidees('en_file')
      : page([])))
    const w = await monter()
    minuteursSimules()
    await valider(w, validee(ADRESSE, 'en_file'))
    await vi.advanceTimersByTimeAsync(40000)
    await flushPromises()
    const encadre = w.find('.lien-zone')

    expect(encadre.text()).toContain("Le courriel est toujours en file d'envoi.")
    expect(bouton(encadre, "Actualiser l'état")).toBeDefined()
    w.unmount()
  })
})

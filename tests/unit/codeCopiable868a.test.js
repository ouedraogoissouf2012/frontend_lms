/**
 * #868-a (recette du 22/12 : CL10, CL11 ; décisions du 23/12/2026) — le code d'inscription se COPIE :
 *   - après la création en fenêtre, l'annonce de la page dit la classe ET son code, avec « Copier le code » ;
 *   - sur la carte d'une classe, « Copier le code » est séparé de « Régénérer » et « Retirer », et l'effet de chacun
 *     sur l'ancien code est dit ;
 *   - la copie passe par utils/copierTexte (extraite de LienActivationEncadre, #418) : presse-papier, sinon sélection
 *     du champ et `execCommand('copy')` ; l'écran dit ce qui s'est réellement passé.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ClasseCreeeAnnonce from '@/components/admin/ClasseCreeeAnnonce.vue'
import EnrolmentCodeCard from '@/components/admin/EnrolmentCodeCard.vue'
import { copierTexte } from '@/utils/copierTexte'

const monter = (composant, props) => mount(composant, { props, global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } })

afterEach(() => { vi.unstubAllGlobals() })

describe('#868-a — utils/copierTexte', () => {
  it('presse-papier disponible : « copie »', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    expect(await copierTexte('K7Q2', null)).toBe('copie')
    expect(writeText).toHaveBeenCalledWith('K7Q2')
  })

  it('sans presse-papier et sans champ : « absent », rien n’est prétendu', async () => {
    vi.stubGlobal('navigator', {})
    expect(await copierTexte('K7Q2', null)).toBe('absent')
  })

  it('presse-papier refusé : repli par sélection du champ', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('refus')) } })
    const champ = document.createElement('input')
    champ.value = 'K7Q2'
    document.body.append(champ)
    document.execCommand = vi.fn(() => true)
    expect(await copierTexte('K7Q2', champ)).toBe('copie')
    champ.remove()
  })

  // Ajoutés AVEC le code (déclaré) : la relecture a trouvé qu'un champ lu AVANT l'attente rouvrait #418.
  it('#418 : le champ, lu APRÈS l’attente par une fonction, a disparu : « absent », jamais « sélectionné »', async () => {
    vi.stubGlobal('navigator', {})
    document.execCommand = vi.fn(() => true)
    expect(await copierTexte('K7Q2', () => null)).toBe('absent')
    expect(document.execCommand).not.toHaveBeenCalled()
  })

  it('#418 : un champ détaché de la page : « absent »', async () => {
    vi.stubGlobal('navigator', {})
    const detache = document.createElement('input')
    expect(await copierTexte('K7Q2', detache)).toBe('absent')
  })
})

describe('#868-a — l’annonce de la classe créée (CL10)', () => {
  it('dit la classe ET son code, avec « Copier le code »', () => {
    const w = monter(ClasseCreeeAnnonce, { classe: { id: 12, libelle: 'BTS 1', code_inscription: 'K7Q2-M9XA' } })
    expect(w.text()).toContain('Classe « BTS 1 » créée.')
    expect(w.find('[data-test="code-cree"]').element.value).toBe('K7Q2-M9XA')
    expect(w.findAll('button').map((b) => b.text())).toContain('Copier le code')
  })

  it('sans code demandé : la classe seule, aucun bouton de copie', () => {
    const w = monter(ClasseCreeeAnnonce, { classe: { id: 12, libelle: 'BTS 1', code_inscription: null } })
    expect(w.text()).toContain('Classe « BTS 1 » créée.')
    expect(w.find('[data-test="code-cree"]').exists()).toBe(false)
    expect(w.findAll('button')).toHaveLength(0)
  })

  it('« Copier le code » : la copie réelle est dite', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(() => Promise.resolve()) } })
    const w = monter(ClasseCreeeAnnonce, { classe: { id: 12, libelle: 'BTS 1', code_inscription: 'K7Q2-M9XA' } })
    await w.find('button').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Code copié.')
  })
})

describe('#868-a — la carte du code (CL11)', () => {
  const classe = { id: 3, libelle: 'Session Data 2026', code: 'SD26', training_session_id: null, code_inscription: { etat: 'actif', valeur: 'Q7RT4K' } }

  it('code actif : « Copier le code » à part, avant « Régénérer » et « Retirer »', () => {
    const w = monter(EnrolmentCodeCard, { classe })
    expect(w.find('.code-copie button').text()).toBe('Copier le code')
    expect(w.findAll('.code-actions button').map((b) => b.text())).toEqual(['Régénérer', 'Retirer'])
  })

  it('l’effet de chaque geste sur l’ancien code est dit', () => {
    const w = monter(EnrolmentCodeCard, { classe })
    expect(w.text()).toContain('Régénérer : l’ancien code cesse de fonctionner ; les élèves déjà inscrits restent inscrits.')
    expect(w.text()).toContain('Retirer : plus aucun code n’ouvre la classe ; les élèves déjà inscrits restent inscrits.')
  })

  it('sans code actif : aucun bouton de copie', () => {
    const w = monter(EnrolmentCodeCard, { classe: { ...classe, code_inscription: { etat: 'absent', valeur: null } } })
    expect(w.find('.code-copie').exists()).toBe(false)
  })
})

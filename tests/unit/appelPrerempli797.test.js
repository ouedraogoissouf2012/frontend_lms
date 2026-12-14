/**
 * #797 (écran de lms_backend#1885 lot 2) — l'appel arrive pré-rempli par le temps cumulé en visio.
 *
 * Contrat serveur : `GET …/appel` ajoute `data.seuil_presence` et, par élève, `presence_calculee`
 * `{ mark, pourcentage, minutes, minutes_base, base, provisoire }` ou `null` sans visio. Le serveur décide seul
 * l'origine (`visio` si la marque égale son calcul clos, sinon `delegated`) : l'écran n'en envoie JAMAIS.
 *
 * Par le VRAI client HTTP (`api.js`) : seul l'adaptateur réseau est remplacé.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import api from '@/services/api'
import { useSeanceAppel } from '@/composables/useSeanceAppel'
import SeanceAppelAction from '@/components/seances/SeanceAppelAction.vue'
import { connexionVisio, estPrerempli, marqueInitiale, origineDeLaMarque, tempsEnVisio } from '@/utils/presenceCalculee'

const clos = (mark, minutes, pourcentage) => ({ mark, pourcentage, minutes, minutes_base: 60, base: 'reelle', provisoire: false })
const AWA = { user_id: 11, nom: 'Awa', mark: null, origin: null, delegated_at: null, presence_visio: 'disconnected', presence_calculee: clos('present', 42, 70) }
const BRICE = { user_id: 12, nom: 'Brice', mark: null, origin: null, delegated_at: null, presence_visio: 'disconnected', presence_calculee: clos('absent', 29, 48) }
const CHANTAL = { user_id: 13, nom: 'Chantal', mark: 'late', origin: 'delegated', delegated_at: '2026-12-13T09:10:00+00:00', presence_visio: 'disconnected', presence_calculee: clos('present', 55, 91) }
const ELI = { user_id: 14, nom: 'Eli', mark: null, origin: null, delegated_at: null, presence_visio: null, presence_calculee: null }
// Une visio a eu lieu, Dédé ne s'y est jamais connecté : le serveur calcule 0 %.
const DEDE = { user_id: 15, nom: 'Dédé', mark: null, origin: null, delegated_at: null, presence_visio: null, presence_calculee: clos('absent', 0, 0) }
const EN_COURS = { ...AWA, presence_calculee: { ...AWA.presence_calculee, mark: 'absent', minutes: 12, pourcentage: 20, base: 'prevue', provisoire: true } }

const appel = (eleves, seuil = 50) => ({ success: true, data: { seance_id: 7, seuil_presence: seuil, eleves } })
let adaptateurOrigine
let envois

function servir(repondre) {
  api.defaults.adapter = async (config) => {
    envois.push({ methode: config.method, corps: config.data ? JSON.parse(config.data) : null })
    const data = repondre(config)
    return { status: 200, statusText: '', data: JSON.stringify(data), headers: { 'content-type': 'application/json' }, config }
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  adaptateurOrigine = api.defaults.adapter
  envois = []
})
afterEach(() => {
  api.defaults.adapter = adaptateurOrigine
})

describe('règles de la présence calculée', () => {
  it('pré-remplit seulement un élève sans marque dont le calcul est clos', () => {
    expect([AWA, BRICE, CHANTAL, ELI, EN_COURS].map(marqueInitiale)).toEqual(['present', 'absent', 'late', null, null])
    expect([AWA, CHANTAL, ELI, EN_COURS].map(estPrerempli)).toEqual([true, false, false, false])
  })

  it('dit le temps : clos en pourcentage, en cours sans verdict', () => {
    expect(tempsEnVisio(AWA.presence_calculee)).toBe('42 min sur 60, 70 %')
    expect(tempsEnVisio(EN_COURS.presence_calculee)).toBe('12 min jusqu’ici, sur 60 prévues')
    expect(tempsEnVisio(null)).toBe('')
  })

  it('un élève jamais connecté n’a qu’une mention ; sans visio démarrée, on le dit', () => {
    expect(connexionVisio(DEDE)).toEqual({ statut: 'Jamais connecté', temps: '' })
    expect(connexionVisio(ELI)).toEqual({ statut: 'Pas de visio', temps: '' })
    expect(connexionVisio(AWA)).toEqual({ statut: 'Venu, puis déconnecté', temps: '42 min sur 60, 70 %' })
  })

  it('dit d’où vient la marque montrée', () => {
    expect(origineDeLaMarque(AWA, 'present')).toBe('calculé depuis la visio')
    expect(origineDeLaMarque(AWA, 'absent')).toBe('corrigé à la main')
    expect(origineDeLaMarque(AWA, null)).toBe('')
    expect(origineDeLaMarque(CHANTAL, 'late')).toBe('marqué à la main')
    expect(origineDeLaMarque({ ...CHANTAL, mark: 'present', origin: 'visio' }, 'present')).toBe('calculé depuis la visio')
    expect(origineDeLaMarque({ ...CHANTAL, origin: 'code' }, 'late')).toBe('émargé par code')
    expect(origineDeLaMarque(ELI, 'absent')).toBe('marqué à la main')
    expect(origineDeLaMarque(EN_COURS, 'absent')).toBe('marqué à la main')
  })
})

describe('useSeanceAppel (vrai client HTTP)', () => {
  it('charge le seuil et pré-remplit ; une marque enregistrée garde la sienne', async () => {
    servir(() => appel([AWA, BRICE, CHANTAL, ELI]))
    const a = useSeanceAppel(ref({ id: 7 }))
    await a.charger()
    expect(a.seuil.value).toBe(50)
    expect(a.marques.value).toEqual({ 11: 'present', 12: 'absent', 13: 'late', 14: null })
    expect(a.prerempli.value).toBe(true)
  })

  it('« Tout valider » envoie les marques pré-remplies, sans aucune origine', async () => {
    servir(() => appel([AWA, BRICE, ELI]))
    const a = useSeanceAppel(ref({ id: 7 }))
    await a.charger()
    expect(await a.enregistrer()).toBe(true)
    const put = envois.find((e) => e.methode === 'put')
    expect(put.corps).toEqual({ marques: [{ user_id: 11, mark: 'present' }, { user_id: 12, mark: 'absent' }] })
  })

  it('visio en cours : rien n’est pré-rempli', async () => {
    servir(() => appel([EN_COURS, ELI]))
    const a = useSeanceAppel(ref({ id: 7 }))
    await a.charger()
    expect(a.marques.value).toEqual({ 11: null, 14: null })
    expect(a.prerempli.value).toBe(false)
  })
})

describe('l’écran de l’appel', () => {
  const stubs = { Modal: { template: '<div><slot /><slot name="footer" /></div>' }, SeanceCodeEmargement: true }

  async function ouvrir(eleves, seuil) {
    servir(() => appel(eleves, seuil))
    const w = mount(SeanceAppelAction, { props: { seance: { id: 7, can_take_attendance: true } }, global: { stubs } })
    await w.find('.btn-appel').trigger('click')
    await flushPromises()
    return w
  }

  it('rappelle le seuil, montre le temps et l’origine, et propose « Tout valider »', async () => {
    const w = await ouvrir([AWA, CHANTAL, ELI], 60)
    expect(w.find('.appel-seuil').text()).toBe('Seuil de présence de l’école : 60 %')
    const lignes = w.findAll('tbody tr')
    expect(lignes[0].text()).toContain('42 min sur 60, 70 %')
    expect(lignes[0].text()).toContain('calculé depuis la visio')
    expect(lignes[1].text()).toContain('marqué à la main')
    expect(lignes[2].find('.appel-temps').exists()).toBe(false)
    expect(w.find('.btn-primary').text()).toBe('Tout valider')
  })

  it('l’appel est un formulaire pleine largeur, soumis par « Tout valider »', async () => {
    const w = await ouvrir([AWA, DEDE])
    const formulaire = w.find('form.appel-formulaire')
    expect(formulaire.exists()).toBe(true)
    expect(formulaire.find('select[name="marque-11"]').exists()).toBe(true)
    expect(w.find('.btn-primary').attributes()).toMatchObject({ type: 'submit', form: formulaire.attributes('id') })
    expect(w.findAll('tbody tr')[1].find('.appel-visio').text()).toBe('Jamais connecté')
    await formulaire.trigger('submit')
    await flushPromises()
    expect(envois.find((e) => e.methode === 'put').corps).toEqual({ marques: [{ user_id: 11, mark: 'present' }, { user_id: 15, mark: 'absent' }] })
  })

  it('une marque changée se dit « corrigé à la main »', async () => {
    const w = await ouvrir([AWA])
    await w.find('select[name="marque-11"]').setValue('absent')
    expect(w.find('tbody tr').text()).toContain('corrigé à la main')
  })

  it('sans pré-remplissage, le bouton reste « Enregistrer l’appel »', async () => {
    const w = await ouvrir([EN_COURS, CHANTAL])
    expect(w.find('select[name="marque-11"]').element.selectedIndex).toBe(0) // « À marquer »
    expect(w.find('tbody tr').text()).toContain('12 min jusqu’ici, sur 60 prévues')
    expect(w.find('.btn-primary').text()).toBe('Enregistrer l’appel')
  })
})

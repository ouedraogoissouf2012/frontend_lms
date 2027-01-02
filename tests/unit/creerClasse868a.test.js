/**
 * #868-a (recette du 22/12 : CL03, CL06, CL09, CL10 ; décisions du responsable produit du 23/12/2026) — la fenêtre
 * « Nouvelle classe », sur le VRAI client HTTP (seul l'adaptateur réseau est remplacé), comme creerClasse632 :
 *   - CL06 : « Nom de la classe », avec un exemple ;
 *   - CL03 : le code devient « Référence interne (facultative) », qui ne donne jamais accès à la classe ;
 *   - CL09 : un choix OBLIGATOIRE, « Nombre de places » (au moins 1) ou « Sans limite » ; aucun envoi sans lui ;
 *   - CL10 : « Créer le code d'inscription maintenant », COCHÉE par défaut ; le code rendu par le serveur
 *     (`data.code_inscription`, lms_backend#1988) est émis avec la classe.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AxiosError } from 'axios'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import api from '@/services/api'
import ClasseCreation from '@/components/admin/ClasseCreation.vue'

let adaptateurOrigine
let requetes

function repondre(status, data) {
  api.defaults.adapter = async (config) => {
    requetes.push({ method: config.method, url: config.url, corps: config.data === undefined ? undefined : JSON.parse(config.data) })
    const response = { status, statusText: '', data: JSON.stringify(data), headers: { 'content-type': 'application/json' }, config }
    if (status >= 200 && status < 300) return response
    throw new AxiosError(`HTTP ${status}`, AxiosError.ERR_BAD_REQUEST, config, {}, response)
  }
}

const CREEE = { success: true, data: { id: 12, libelle: 'BTS 1 – Groupe A', code: null, effectif: 30, code_inscription: 'K7Q2-M9XA' } }
const champ = (w, nom) => w.find(`[data-champ="${nom}"]`)
const etiquette = (w, nom) => w.find(`label[for="${champ(w, nom).attributes('id')}"]`).text()

async function creer(w) {
  await w.find('form').trigger('submit')
  await flushPromises()
}

beforeEach(() => {
  setActivePinia(createPinia())
  adaptateurOrigine = api.defaults.adapter
  requetes = []
})
afterEach(() => { api.defaults.adapter = adaptateurOrigine })

describe('#868-a — les libellés (CL03, CL06)', () => {
  it('« Nom de la classe », avec un exemple ; « Référence interne (facultative) », qui n’ouvre pas la classe', () => {
    const w = mount(ClasseCreation)
    expect(etiquette(w, 'libelle')).toBe('Nom de la classe')
    expect(w.text()).toContain('Par exemple : BTS 1 – Groupe A')
    expect(etiquette(w, 'code')).toBe('Référence interne (facultative)')
    expect(w.text()).toContain('Elle ne donne pas accès à la classe : le code d’inscription est à part.')
  })
})

describe('#868-a — la capacité, un choix obligatoire (CL09)', () => {
  it('deux choix, aucun coché : « Nombre de places » et « Sans limite », dans un groupe nommé', () => {
    const w = mount(ClasseCreation)
    const groupe = w.find('fieldset[data-champ="capacite"]')
    expect(groupe.find('legend').text()).toBe('Capacité')
    const choix = groupe.findAll('input[type="radio"]')
    expect(choix.map((c) => c.element.value)).toEqual(['places', 'sans_limite'])
    expect(choix.map((c) => c.element.checked)).toEqual([false, false])
    expect(groupe.text()).toContain('Nombre de places')
    expect(groupe.text()).toContain('Sans limite')
  })

  it('sans choix : aucun appel, le refus est dit sous le groupe', async () => {
    repondre(201, CREEE)
    const w = mount(ClasseCreation)
    await champ(w, 'libelle').setValue('BTS 1')
    await creer(w)
    expect(requetes).toHaveLength(0)
    expect(w.find('fieldset[data-champ="capacite"]').text()).toContain('Choisissez un nombre de places ou « Sans limite ».')
  })

  it('« Nombre de places » : 0 ou vide est refusé sans appel (au moins 1 place)', async () => {
    repondre(201, CREEE)
    const w = mount(ClasseCreation)
    await champ(w, 'libelle').setValue('BTS 1')
    await w.find('input[type="radio"][value="places"]').setValue(true)
    for (const valeur of ['', '0']) {
      await champ(w, 'effectif').setValue(valeur)
      await creer(w)
      expect(requetes).toHaveLength(0)
      expect(w.find('fieldset[data-champ="capacite"]').text()).toContain('Indiquez au moins 1 place.')
    }
  })

  it('« Nombre de places » : l’entier part dans `effectif`, sans `sans_limite`', async () => {
    repondre(201, CREEE)
    const w = mount(ClasseCreation)
    await champ(w, 'libelle').setValue('BTS 1')
    await w.find('input[type="radio"][value="places"]').setValue(true)
    await champ(w, 'effectif').setValue('30')
    await creer(w)
    expect(requetes[0].corps).toMatchObject({ libelle: 'BTS 1', effectif: 30 })
    expect(requetes[0].corps).not.toHaveProperty('sans_limite')
  })

  it('« Sans limite » : `sans_limite: true`, sans `effectif`', async () => {
    repondre(201, CREEE)
    const w = mount(ClasseCreation)
    await champ(w, 'libelle').setValue('BTS 1')
    await w.find('input[type="radio"][value="sans_limite"]').setValue(true)
    await creer(w)
    expect(requetes[0].corps).toMatchObject({ libelle: 'BTS 1', sans_limite: true })
    expect(requetes[0].corps).not.toHaveProperty('effectif')
  })
})

describe('#868-a — le code d’inscription avec la classe (CL10)', () => {
  it('« Créer le code d’inscription maintenant » : une case étiquetée, COCHÉE par défaut', () => {
    const w = mount(ClasseCreation)
    const caseCode = w.find('input#emettre-code[type="checkbox"]')
    expect(caseCode.element.checked).toBe(true)
    expect(w.find('label[for="emettre-code"]').text()).toBe('Créer le code d’inscription maintenant')
  })

  it('cochée : `emettre_code: true` ; décochée : `emettre_code: false`', async () => {
    for (const cochee of [true, false]) {
      requetes = []
      repondre(201, CREEE)
      const w = mount(ClasseCreation)
      await champ(w, 'libelle').setValue('BTS 1')
      await w.find('input[type="radio"][value="sans_limite"]').setValue(true)
      await w.find('#emettre-code').setValue(cochee)
      await creer(w)
      expect(requetes[0].corps.emettre_code).toBe(cochee)
    }
  })

  it('201 : la classe émise porte le code rendu par le serveur', async () => {
    repondre(201, CREEE)
    const w = mount(ClasseCreation)
    await champ(w, 'libelle').setValue('BTS 1 – Groupe A')
    await w.find('input[type="radio"][value="places"]').setValue(true)
    await champ(w, 'effectif').setValue('30')
    await creer(w)
    expect(w.emitted('creee')[0][0]).toMatchObject({ id: 12, code_inscription: 'K7Q2-M9XA' })
  })
})

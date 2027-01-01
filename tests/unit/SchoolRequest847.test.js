/**
 * #847 — /ouvrir-une-ecole au montage, selon la maquette « Proposition 2 » validée par le user (14/12) : les textes, les
 * champs visibles, la partie facultative (aria-expanded), les erreurs (aria-invalid, aria-describedby, encadré
 * role="alert"), la demande envoyée (role="status"). jsdom ne calcule ni couleurs ni tailles : le rendu réel, en clair
 * et en sombre, est mesuré par l'E2E e2e/parcours-ouvrir-une-ecole.mjs. Les couleurs sont lues ici dans le CODE.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const submitSchoolRequest = vi.fn()
vi.mock('@/services/schoolRegistration', () => ({
  submitSchoolRequest: (...a) => submitSchoolRequest(...a),
}))

import SchoolRequest from '@/views/SchoolRequest.vue'
import tailwind from '../../tailwind.config.js'

const RACINE = resolve(__dirname, '../..')
const RouterLinkStub = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const monter = () => mount(SchoolRequest, { attachTo: document.body, global: { stubs: { 'router-link': RouterLinkStub, RouterLink: RouterLinkStub } } })
const SANS_FIN = 'Adresse incomplète : il manque la fin, par exemple « .ci » ou « .com ».'

async function saisir(w, id, valeur, { quitter = true } = {}) {
  const champ = w.find(`#${id}`)
  await champ.setValue(valeur)
  if (quitter) await champ.trigger('blur')
}

/** #865 E01 : le type d'établissement, un bouton radio par type (la valeur est celle du contrat serveur). */
async function choisirType(w, valeur = 'lycee_ou_college') {
  await w.find(`input[type="radio"][name="type_etablissement"][value="${valeur}"]`).setValue(true)
}

async function envoyer(w) {
  await w.find('form').trigger('submit')
  await flushPromises()
}

const decrit = (w, id) => (w.find(`#${id}`).attributes('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
  .map((ref) => w.find(`#${ref}`)).map((e) => (e.exists() ? e.text() : '(absent)')).join(' | ')

describe('#847 — le formulaire, textes de la maquette', () => {
  beforeEach(() => {
    submitSchoolRequest.mockReset()
    document.body.innerHTML = ''
  })

  it('le panneau : marque, accroche, 4 points forts, 3 étapes', () => {
    const w = monter()
    const panneau = w.find('aside')
    expect(panneau.exists()).toBe(true)
    const texte = panneau.text()
    for (const t of [
      'KLASSCI LMS',
      'Votre école en ligne, prête à enseigner.',
      'Classes, cours en visio, évaluations et suivi des élèves, au même endroit.',
      'Classes, matières et emplois du temps',
      'Séances en visio, sans autre logiciel',
      'Évaluations, copies et corrections',
      'Présences et absences suivies',
      'Comment ça se passe',
      'Vous envoyez la demande',
      "KLASSCI l'examine et la valide",
      'Vous activez votre compte par e-mail',
    ]) expect(texte).toContain(t)
    w.unmount()
  })

  it('le titre, l’accroche, les champs visibles avec leur libellé, et le lien de connexion', () => {
    const w = monter()
    // #865 : le titre de la page est celui de son entrée sur la connexion (#864).
    expect(w.findAll('h1').map((h) => h.text())).toContain('Demander un espace pour mon école')
    expect(w.text()).toContain("Cinq informations suffisent. Aucun compte n'est créé avant la validation.")
    const libelles = Object.fromEntries(w.findAll('form label').map((l) => [l.attributes('for'), l.text()]))
    expect(libelles).toEqual(expect.objectContaining({
      nom_demandeur: 'Votre nom',
      email_demandeur: 'Adresse e-mail professionnelle',
      nom_ecole: "Nom de l'école",
      usage_prevu: 'Formations prévues',
    }))
    expect(w.find('#email_demandeur').attributes('type')).toBe('email')
    expect(w.find('#usage_prevu').element.tagName).toBe('TEXTAREA')
    expect(w.find('#nom_demandeur').attributes('autocomplete')).toBe('name')
    expect(w.find('#email_demandeur').attributes('autocomplete')).toBe('email')
    expect(w.find('#nom_ecole').attributes('autocomplete')).toBe('organization')
    expect(decrit(w, 'email_demandeur')).toBe("Le lien d'activation arrivera ici. Vous serez l'administrateur de l'école.")
    expect(w.text()).toContain('Vous avez déjà un compte ?')
    expect(w.find('a[href="/login"]').text()).toBe('Se connecter')
    expect(w.find('button[type="submit"]').text()).toBe('Envoyer la demande')
    w.unmount()
  })

  it('le téléphone derrière un bouton aria-expanded, qui contrôle sa zone (#865 : le code d’école est retiré)', async () => {
    const w = monter()
    const bouton = w.findAll('button').find((b) => b.text() === 'Ajouter un téléphone (facultatif)')
    expect(bouton).toBeTruthy()
    expect(bouton.attributes('type')).toBe('button')
    expect(bouton.attributes('aria-expanded')).toBe('false')
    const zone = w.find(`#${bouton.attributes('aria-controls')}`)
    expect(zone.exists()).toBe(true)
    expect(zone.isVisible()).toBe(false)
    await bouton.trigger('click')
    expect(bouton.attributes('aria-expanded')).toBe('true')
    expect(zone.isVisible()).toBe(true)
    expect(zone.find('#telephone_demandeur').attributes('type')).toBe('tel')
    expect(zone.findAll('input, textarea, select').map((c) => c.attributes('id'))).toEqual(['telephone_demandeur'])
    w.unmount()
  })
})

describe('#847 — les erreurs', () => {
  beforeEach(() => {
    submitSchoolRequest.mockReset()
    document.body.innerHTML = ''
  })

  it('à la sortie du champ : aria-invalid, et aria-describedby désigne le message de la maquette', async () => {
    const w = monter()
    await saisir(w, 'email_demandeur', 'direction@monecole', { quitter: false })
    expect(w.find('#email_demandeur').attributes('aria-invalid')).not.toBe('true')
    await w.find('#email_demandeur').trigger('blur')
    expect(w.find('#email_demandeur').attributes('aria-invalid')).toBe('true')
    expect(decrit(w, 'email_demandeur')).toBe(SANS_FIN)
    w.unmount()
  })

  it('un envoi refusé : l’encadré role="alert", un lien par champ, le compteur des formations, aucun appel', async () => {
    const w = monter()
    await saisir(w, 'nom_demandeur', 'Awa Koné')
    await saisir(w, 'email_demandeur', 'direction@monecole')
    await saisir(w, 'nom_ecole', "Institut Supérieur d'Abidjan")
    await choisirType(w)
    await saisir(w, 'usage_prevu', 'Licence', { quitter: false })
    await envoyer(w)
    expect(submitSchoolRequest).not.toHaveBeenCalled()
    const alerte = w.find('[role="alert"]')
    expect(alerte.exists()).toBe(true)
    expect(alerte.text()).toContain("2 champs à corriger avant l'envoi")
    expect(alerte.findAll('a').map((a) => [a.attributes('href'), a.text()])).toEqual([
      ['#email_demandeur', 'Adresse e-mail'],
      ['#usage_prevu', 'Formations prévues'],
    ])
    expect(w.find('#usage_prevu').attributes('aria-invalid')).toBe('true')
    expect(decrit(w, 'usage_prevu')).toBe('Décrivez-les en 10 caractères au moins.')
    expect(w.text()).toContain('7 / 10')
    expect(w.find('#nom_demandeur').attributes('aria-invalid')).not.toBe('true')
    expect(document.activeElement).toBe(alerte.element)
    w.unmount()
  })

  it('un lien de l’encadré met le focus sur son champ', async () => {
    const w = monter()
    await envoyer(w)
    await w.find('[role="alert"] a[href="#usage_prevu"]').trigger('click')
    expect(document.activeElement).toBe(w.find('#usage_prevu').element)
    w.unmount()
  })

  it('une 422 du serveur : le message sous son champ, la partie facultative ouverte', async () => {
    submitSchoolRequest.mockRejectedValue({ response: { status: 422 }, fieldErrors: { telephone_demandeur: ['Ce numéro de téléphone est refusé.'] } })
    const w = monter()
    await saisir(w, 'nom_demandeur', 'Awa Koné')
    await saisir(w, 'email_demandeur', 'direction@monecole.ci')
    await saisir(w, 'nom_ecole', "Institut Supérieur d'Abidjan")
    await choisirType(w)
    await saisir(w, 'usage_prevu', 'Licence informatique')
    const bouton = w.findAll('button').find((b) => b.attributes('aria-expanded'))
    await bouton.trigger('click')
    await saisir(w, 'telephone_demandeur', '+225 07 00 00 00')
    await bouton.trigger('click')
    expect(bouton.attributes('aria-expanded')).toBe('false')
    await envoyer(w)
    expect(submitSchoolRequest).toHaveBeenCalledTimes(1)
    expect(bouton.attributes('aria-expanded')).toBe('true')
    expect(w.find('#telephone_demandeur').attributes('aria-invalid')).toBe('true')
    expect(decrit(w, 'telephone_demandeur')).toBe('Ce numéro de téléphone est refusé.')
    expect(w.find('[role="alert"]').findAll('a').map((a) => a.attributes('href'))).toEqual(['#telephone_demandeur'])
    w.unmount()
  })
})

describe('#847 — la demande envoyée', () => {
  beforeEach(() => {
    submitSchoolRequest.mockReset()
    document.body.innerHTML = ''
  })

  it('un écran role="status" : l’école, les 3 étapes (la 1re terminée), l’adresse, le conseil, le retour', async () => {
    submitSchoolRequest.mockResolvedValue({ data: { success: true } })
    const w = monter()
    await saisir(w, 'nom_demandeur', 'Awa Koné')
    await saisir(w, 'email_demandeur', 'direction@monecole.ci')
    await saisir(w, 'nom_ecole', "Institut Supérieur d'Abidjan")
    await choisirType(w)
    await saisir(w, 'usage_prevu', 'Licence informatique et BTS gestion, en ligne')
    await envoyer(w)
    expect(w.find('form').exists()).toBe(false)
    const statut = w.find('[role="status"]')
    expect(statut.exists()).toBe(true)
    expect(statut.find('h1').text()).toBe('Demande envoyée')
    expect(statut.text()).toContain("Nous avons bien reçu la demande d'ouverture de Institut Supérieur d'Abidjan.")
    const etapes = statut.findAll('ol > li')
    expect(etapes.map((e) => e.find('strong').text())).toEqual(['Demande envoyée', 'Examen par KLASSCI', 'Activation de votre compte'])
    expect(etapes[0].text()).toContain('Étape terminée')
    expect(etapes[0].text()).toContain("C'est fait.")
    expect(etapes[1].text()).toContain("Vous n'avez rien à faire pendant ce temps.")
    expect(etapes[2].text()).toContain('Si la demande est acceptée, un lien arrive à direction@monecole.ci : vous y choisissez votre mot de passe.')
    expect(statut.text()).toContain('Rien reçu ? Regardez dans les courriers indésirables avant de refaire une demande.')
    expect(statut.find('a[href="/login"]').text()).toBe('Retour à la connexion')
    w.unmount()
  })
})

describe('#847 — les couleurs propres de la page, lues dans le code', () => {
  const DOSSIER = resolve(RACINE, 'src/components/ouvrirEcole')
  const FICHIERS = [
    'src/views/SchoolRequest.vue',
    ...(existsSync(DOSSIER) ? readdirSync(DOSSIER) : []).filter((f) => f.endsWith('.vue')).map((f) => `src/components/ouvrirEcole/${f}`),
  ]

  it('les composants de la page existent (anti faux vert : la liste lue ci-dessous n’est pas vide)', () => {
    expect(FICHIERS.length).toBeGreaterThan(4)
  })

  it('la bordure de champ de la maquette (#7c8799) est une couleur NOMMÉE par son usage', () => {
    expect(tailwind.theme.extend.colors['bordure-champ-acces']).toBe('#7c8799')
  })

  it.each(FICHIERS)('%s : aucune variante dark: (la page garde ses couleurs), aucune couleur arbitraire', (fichier) => {
    const source = readFileSync(resolve(RACINE, fichier), 'utf8')
    expect(source).not.toMatch(/\bdark:/)
    expect(source).not.toMatch(/-\[#[0-9a-f]{3,8}\]/i)
    expect(source).not.toMatch(/#[0-9a-f]{6}\b/i)
  })

  it('la vue n’utilise ni FormPage ni FormGrid, ni la carte de #843', () => {
    const source = readFileSync(resolve(RACINE, 'src/views/SchoolRequest.vue'), 'utf8')
    expect(source).not.toMatch(/Form(Page|Grid)/)
    expect(source).not.toMatch(/max-w-md|bg-gradient-to-br/)
  })
})

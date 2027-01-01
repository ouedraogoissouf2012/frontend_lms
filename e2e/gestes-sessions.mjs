// Les gestes de l'écran « Sessions de formation » (#611, #606), communs à ses parcours fonctionnels.
import { ATTENTE, appel, bouton, refusServeur } from './gestes.mjs'

/**
 * #867-b : l'écran ouvre ses formulaires de création en FENÊTRE (« Nouvelle formation », « Nouvelle session ») ; l'écran
 * d'avant les posait sur la page. L'AVANT d'une PR rejoue ces gestes sur `dev` : les deux écrans sont reconnus, rien
 * d'autre. On attend le champ OU le bouton ; le bouton seul est cliqué, puis le champ attendu dans la fenêtre.
 * @param {import('playwright').Page} page
 * @param {string} ouvreur le nom exact du bouton qui ouvre la fenêtre
 * @param {string} champ le sélecteur d'un champ du formulaire
 * @returns {Promise<import('playwright').Locator|null>} le bouton qui a ouvert la fenêtre, ou null (écran d'avant)
 */
export async function ouvrirLaCreation(page, ouvreur, champ) {
  const bouton = page.getByRole('button', { name: ouvreur, exact: true }).first()
  const saisie = page.locator(champ).first()
  await saisie.or(bouton).first().waitFor({ state: 'visible', timeout: ATTENTE })
  if (await saisie.isVisible()) return null
  await bouton.click()
  await saisie.waitFor({ state: 'visible', timeout: ATTENTE })
  return bouton
}

/**
 * Crée un programme, puis une session de ce programme, PAR L'ÉCRAN (#867-b : chacun dans sa fenêtre). Depuis #606, la formation se CHOISIT dans la liste
 * (`<select id="program_id">`, remplie par GET /programs) par son titre : le geste prouve que le programme créé y figure.
 * @param {import('playwright').Page} page - l'écran des sessions, ouvert
 * @param {{ programme: string, session: string, debut?: string }} donnees - `debut` au format AAAA-MM-JJ, facultatif
 * @returns {Promise<object>} `{}` si les deux créations réussissent, `{ rouge }` sinon
 */
export async function creerProgrammeEtSession(page, { programme, session, debut }) {
  await ouvrirLaCreation(page, 'Nouvelle formation', '#titre')
  await page.fill('#titre', programme)
  const reponseProgramme = appel(page, 'POST', '/programs')
  // #783 : « Créer le programme » est devenu « Créer la formation ». L'AVANT d'une PR rejoue ces gestes sur `dev` :
  // les deux libellés sont reconnus, rien d'autre.
  await page.getByRole('button', { name: /^\s*Créer (?:la formation|le programme)\s*$/ }).first().click()
  const refusProgramme = await refusServeur(page, reponseProgramme, 'la création du programme')
  if (refusProgramme) return refusProgramme
  // La liste est relue après la création : on attend que le programme y figure, puis on le CHOISIT par son titre.
  await ouvrirLaCreation(page, 'Nouvelle session', 'select#program_id')
  const liste = page.locator('select#program_id')
  await liste.locator('option', { hasText: programme }).first().waitFor({ state: 'attached', timeout: ATTENTE })
  await liste.selectOption({ label: programme })
  await page.fill('#libelle', session)
  if (debut) await page.fill('#starts_on', debut)
  const reponseSession = appel(page, 'POST', '/training-sessions')
  await bouton(page, 'Créer la période').click()
  return (await refusServeur(page, reponseSession, 'la création de la session')) ?? {}
}

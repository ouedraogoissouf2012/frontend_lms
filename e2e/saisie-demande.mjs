// #865 E01 — saisir le formulaire de /ouvrir-une-ecole comme un visiteur, pour TOUS les parcours qui l'envoient
// (parcours-ouvrir-une-ecole.mjs, parcours-indicatif-pays.mjs). Une seule façon de remplir, donc un seul endroit à
// changer quand le formulaire change : le type d'établissement est un groupe de boutons radio (décision du user du
// 01/01/2027), qu'un `fill` ne coche pas — le champ restait vide, la page refusait l'envoi et aucun POST ne partait.
//
// L'ordre des clés est celui de la saisie : le type avant sa précision, qui n'existe qu'avec « Autre ».

/** Remplit chaque champ (puis le quitte, comme au clavier) ; coche le bouton radio du type choisi. */
export async function saisirLaDemande(page, valeurs) {
  for (const [id, valeur] of Object.entries(valeurs)) {
    if (id === 'type_etablissement') {
      // Un bouton radio par type ; la valeur est celle du contrat serveur.
      await page.locator(`input[type="radio"][name="${id}"][value="${valeur}"]`).check({ timeout: 5000 }).catch(() => {})
      continue
    }
    const champ = page.locator(`#${id}`)
    await champ.fill(valeur, { timeout: 5000 }).catch(() => {})
    await champ.press('Tab', { timeout: 5000 }).catch(() => {})
  }
}

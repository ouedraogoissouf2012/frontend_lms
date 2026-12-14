import { ERROR_MESSAGES } from '@/constants/errorMessages'

/**
 * #780 (règle R2 de src/components/ui/README.md) — range les erreurs de validation du serveur : celles d'un champ de
 * l'écran SOUS ce champ, les autres ensemble, pour l'alerte du conteneur de l'action (la fenêtre, la zone `message`
 * de FormPage). Jamais dans un bandeau de page, hors de vue.
 *
 * Même sémantique que la boucle recopiée dans 8 composables (useClasseCreation:50, useMonProfil:29…, dette #808) :
 * les messages d'une clé sont joints par une espace ; une clé sans texte donne le message générique de validation.
 * Deux écarts, voulus : deux clés du serveur pour un même champ gardent leurs deux messages (une copie écrasait la
 * première), et une propriété héritée (`constructor`) n'est jamais prise pour un champ.
 *
 * @param {Record<string, string|string[]>|null|undefined} fieldErrors `err.fieldErrors` (api.js:68, format Laravel)
 * @param {Record<string, string>} correspondance clé du serveur → nom du champ à l'écran
 * @returns {{ parChamp: Record<string, string>, reste: string }}
 */
export function repartirErreurs(fieldErrors, correspondance) {
  const parChamp = {}
  const ailleurs = []

  for (const [cle, textes] of Object.entries(fieldErrors ?? {})) {
    const texte = [].concat(textes).filter((t) => typeof t === 'string' && t.trim()).join(' ') || ERROR_MESSAGES.validation
    const champ = Object.hasOwn(correspondance, cle) ? correspondance[cle] : null
    if (champ) parChamp[champ] = parChamp[champ] ? `${parChamp[champ]} ${texte}` : texte
    else ailleurs.push(texte)
  }

  return { parChamp, reste: ailleurs.join(' ') }
}

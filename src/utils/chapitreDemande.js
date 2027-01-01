/**
 * #913 (F3) : le lien direct vers un chapitre d'une leçon (`/student/lessons/:id?chapitre=<id>`), que la fiche de
 * classe donne à « Voir l'enregistrement ». L'index du chapitre demandé parmi ceux de la leçon ; le premier (0) si
 * rien n'est demandé, ou si le chapitre demandé n'est pas dans la leçon (jamais un écran vide).
 *
 * @param {{ id: number }[]} chapitres les chapitres de la leçon, dans l'ordre d'affichage
 * @param {unknown} demande la valeur de `?chapitre=` (texte de l'adresse)
 */
export function indexDuChapitreDemande(chapitres, demande) {
  if (typeof demande !== 'string' || !/^[1-9]\d*$/.test(demande)) return 0
  const index = chapitres.findIndex((c) => Number(c?.id) === Number(demande))
  return index < 0 ? 0 : index
}

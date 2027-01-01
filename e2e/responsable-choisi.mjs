// #871 (lms_backend#1941, point 3) — les constats du parcours « la gestion choisit l'enseignant responsable »
// (e2e/parcours-responsable-choisi.mjs), purs pour être testés (tests/unit/e2eResponsableChoisi871.test.js). Le parcours
// lit l'écran, les requêtes qu'il envoie et les réponses du serveur ; ce module dit ce qui est attendu, et pourquoi.
// Rien de lu n'est jamais vert.

/** L'option qui laisse la séance à la gestion, et la marque d'un compte en attente d'activation. */
export const LIBELLE_AUCUN = 'Aucun (la gestion)'
export const MARQUE_INVITATION = '(invitation en attente)'
export const MARQUE_ACTUEL = '(actuel)'
/** Un code brut du serveur (`responsable_non_eligible`, `seance_schedule_conflict`) ne paraît jamais. */
const CODE_BRUT = /\b[a-z]+(?:_[a-z]+)+\b/

const estTexte = (t) => typeof t === 'string' && t.trim() !== ''
const sansCodeBrut = (t) => estTexte(t) && !CODE_BRUT.test(t)

/**
 * Les options attendues : les deux éligibles (l'invité marqué en attente), puis « Aucun (la gestion) » en dernier.
 * @param {string[]} offertes libellés lus
 * @param {{ formateur: { nom: string }, invite: { nom: string } }} c
 */
export function optionsDuCouple(offertes, c) {
  if (!Array.isArray(offertes) || offertes.length !== 3 || offertes[2] !== LIBELLE_AUCUN) return false
  const eligibles = offertes.slice(0, 2).sort()
  return eligibles.join('|') === [c.formateur.nom, `${c.invite.nom} ${MARQUE_INVITATION}`].sort().join('|')
}

/**
 * Un envoi lu : le `responsable_id` PARTI (clé présente, valeur attendue ; `null` compris), le statut, et l'enseignant
 * que le serveur rend (`responsable_id` de la séance, POST et PUT rendent la séance).
 * @param {{ envoye?: *, statut?: number, rendu?: ?number }} lu
 * @param {?number} attendu l'id envoyé attendu
 * @param {number} statut
 * @param {?number} rendu le `responsable_id` rendu attendu
 */
export function envoiJuste(lu, attendu, statut, rendu) {
  return Boolean(lu) && lu.envoye === attendu && lu.statut === statut && lu.rendu === rendu
}

/** Le choix attendu à la création : l'admin choisit l'invité, le coordinateur garde le proposé. */
export const choixDuCompte = (compte, c) => (compte === 'admin' ? c.invite : c.formateur)

export const CONSTATS = Object.freeze([
  {
    ou: 'liste',
    libelle: 'Nouvelle séance : la liste des éligibles du couple, lue au serveur (GET responsables-eligibles)',
    attendu: 'HTTP 200 ; le formateur, l’invité marqué « (invitation en attente) », puis « Aucun (la gestion) »',
    juger: (lu, c) => lu?.statut === 200 && optionsDuCouple(lu?.offertes, c),
  },
  {
    ou: 'prerempli',
    libelle: 'Nouvelle séance : le champ est prérempli par le responsable proposé (meta.responsable_propose_id)',
    attendu: 'le formateur du couple choisi',
    juger: (lu, c) => lu === c.formateur.nom,
  },
  {
    ou: 'creation',
    libelle: 'Nouvelle séance : le responsable choisi part (responsable_id) et le serveur le retient',
    attendu: 'admin : l’invité ; coordinateur : le proposé ; HTTP 201, le responsable rendu est celui envoyé',
    juger: (lu, c) => envoiJuste(lu, choixDuCompte(c.compte, c).id, 201, choixDuCompte(c.compte, c).id),
  },
  {
    ou: 'modification',
    libelle: 'Modifier : le champ est prérempli par le responsable actuel, parmi les éligibles',
    attendu: 'le formateur choisi ; les deux éligibles et « Aucun (la gestion) »',
    juger: (lu, c) => lu?.choisi === c.formateur.nom && optionsDuCouple(lu?.offertes, c),
  },
  {
    ou: 'conflit',
    libelle: 'Modifier : un responsable pris à ce créneau est refusé (409), dit lisiblement',
    attendu: 'HTTP 409 ; un message sans code brut, la séance en cause « (même enseignant) »',
    juger: (lu) => lu?.statut === 409 && sansCodeBrut(lu?.message) && estTexte(lu?.conflits) && lu.conflits.toLowerCase().includes('même enseignant'),
  },
  {
    ou: 'aucun',
    libelle: 'Modifier : « Aucun (la gestion) » envoie responsable_id null ; la séance revient à la gestion',
    attendu: 'null envoyé, HTTP 200, la séance rendue sans responsable',
    juger: (lu) => envoiJuste(lu, null, 200, null),
  },
  {
    ou: 'retour',
    libelle: 'Modifier : l’actuel non éligible est dit « (actuel) » ; choisir le formateur le rend responsable',
    attendu: '« <admin> (actuel) » choisi à l’ouverture ; le formateur envoyé, HTTP 200 et rendu',
    juger: (lu, c) => lu?.choisi === `${c.admin.nom} ${MARQUE_ACTUEL}` && envoiJuste(lu, c.formateur.id, 200, c.formateur.id),
  },
  {
    ou: 'refus',
    libelle: 'Nouvelle séance : un responsable non éligible est refusé (422), dit lisiblement, et la liste relue',
    attendu: 'HTTP 422 ; un message et une erreur sous le champ, sans code brut ; une 2e lecture de la liste',
    juger: (lu) => lu?.statut === 422 && sansCodeBrut(lu?.message) && sansCodeBrut(lu?.champ) && lu?.relectures >= 2,
  },
])

/** L'enseignant crée sa séance sans ce champ : ni champ, ni lecture de la liste. */
export const CONSTAT_ENSEIGNANT = Object.freeze({
  ou: 'enseignant',
  libelle: 'Nouvelle séance (enseignant) : aucun champ « Enseignant responsable », aucune lecture de la liste',
  attendu: 'le formulaire ouvert ; 0 champ, 0 requête responsables-eligibles',
  juger: (lu) => lu?.ouvert === true && lu?.champs === 0 && lu?.lectures === 0,
})

const decrire = (lu) => (lu === undefined || lu === null ? 'rien de lu' : JSON.stringify(lu))

/**
 * @param {Object} lectures ce que le parcours a lu pour un compte et une taille
 * @param {Object} contexte `prepare` (formateur, invite, admin) et le compte
 */
export function constater(lectures, contexte) {
  const liste = contexte?.compte === 'enseignant' ? [CONSTAT_ENSEIGNANT] : CONSTATS
  return liste.map((c) => {
    const lu = lectures?.[c.ou]
    let vert = false
    if (lu !== undefined && lu !== null && contexte?.formateur) {
      try { vert = c.juger(lu, contexte) === true } catch { vert = false }
    }
    return { libelle: c.libelle, attendu: c.attendu, lu: decrire(lu), vert }
  })
}

/**
 * Le résumé Markdown. Un échec de parcours, ou aucun résultat, est ROUGE.
 * @param {Array<{ compte: string, taille: string, echec?: ?string, constats: Array }>} resultats
 */
export function resumeResponsableChoisi(resultats) {
  const lignes = ['### #871 — la gestion choisit l’enseignant responsable (lms_backend#1941, point 3)', '']
  let vert = Array.isArray(resultats) && resultats.length > 0
  for (const r of resultats ?? []) {
    lignes.push(`#### ${r.compte}, ${r.taille}`)
    if (r.echec) {
      vert = false
      lignes.push(`- ROUGE : ${r.echec}`)
    }
    for (const c of r.constats ?? []) {
      if (!c.vert) vert = false
      lignes.push(`- ${c.vert ? 'VERT' : 'ROUGE'} : ${c.libelle} — attendu ${c.attendu} ; lu ${c.lu}`)
    }
    lignes.push('')
  }
  lignes.push(`Verdict : ${vert ? 'VERT' : 'ROUGE'}`)
  return { vert, markdown: `${lignes.join('\n')}\n` }
}

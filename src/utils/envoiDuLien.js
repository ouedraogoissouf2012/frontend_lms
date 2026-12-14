/**
 * #781 — ce que l'écran dit de l'envoi du lien d'activation, construit sur les champs STRUCTURÉS du serveur (lms#1882),
 * jamais sur son message :
 * - `activation_envoyee_a` : l'adresse à laquelle le lien part, `null` sans canal de courriel (validation seulement) ;
 * - `activation_envoi{etat, le}` : `en_file`, `envoye`, `echec`, ou `null` sans envoi.
 *
 * `envoye` veut dire « remis au service d'envoi, qui l'a accepté » : le LMS ne sait pas si le courriel est arrivé.
 * L'écran dit donc « envoyé », jamais « reçu ».
 */
import { formatDateHeure } from '@/utils/formatters'

const BOUTON_COURRIEL = 'Terminer'
const BOUTON_A_LA_MAIN = "J'ai transmis le lien"

/** L'envoi ne bougera plus : inutile de le relire. */
export const envoiAcheve = (envoi) => envoi?.etat === 'envoye' || envoi?.etat === 'echec'

const dateDe = (envoi) => formatDateHeure(envoi?.le, { fallback: '' })

/**
 * L'encadré affiché juste après « Valider ».
 *
 * @param {{ ecole: string, adresse: string|null, envoi: {etat: string|null, le: string|null}|null,
 *   demandeur: { nom: string, email: string } }} validation
 * @returns {{ titre: string, ligne: string, conseil: string, parCourriel: boolean, libelleDuLien: string,
 *   bouton: string, raison: string }}
 */
export function annonceDeLaValidation({ ecole, adresse, envoi, demandeur }) {
  const parCourriel = Boolean(adresse) && (envoi?.etat === 'en_file' || envoi?.etat === 'envoye')
  const bouton = parCourriel ? BOUTON_COURRIEL : BOUTON_A_LA_MAIN

  return {
    titre: `École « ${ecole} » ouverte.`,
    ...ceQuiEstDit(adresse, envoi, demandeur),
    parCourriel,
    libelleDuLien: parCourriel
      ? "Lien de secours, à transmettre seulement si le courriel n'arrive pas."
      : "Lien d'activation, affiché une seule fois.",
    bouton,
    raison: parCourriel
      ? `Pour valider une autre demande, cliquez d'abord « ${bouton} » : le lien de secours ne sera plus affiché.`
      : `Pour valider une autre demande, cliquez d'abord « ${bouton} » : le lien ne sera plus affiché.`,
  }
}

/** La ligne d'état et son conseil, selon ce que le serveur dit de l'envoi. */
function ceQuiEstDit(adresse, envoi, demandeur) {
  if (!adresse) {
    return {
      ligne: `Aucun courriel n'est envoyé. Transmettez vous-même le lien ci-dessous à ${demandeur.nom} (${demandeur.email}).`,
      conseil: '',
    }
  }
  switch (envoi?.etat) {
    case 'en_file':
      return { ligne: `Lien d'activation en cours d'envoi par courriel à ${adresse}.`, conseil: '' }
    case 'envoye': {
      const date = dateDe(envoi)
      return {
        ligne: date
          ? `Lien d'activation envoyé par courriel à ${adresse} le ${date}.`
          : `Lien d'activation envoyé par courriel à ${adresse}.`,
        conseil: "S'il n'arrive pas, utilisez le lien de secours.",
      }
    }
    case 'echec':
      return {
        ligne: `L'envoi du courriel à ${adresse} a échoué. Transmettez vous-même le lien ci-dessous à ${demandeur.nom}.`,
        conseil: '',
      }
    default:
      return { ligne: `Lien d'activation adressé par courriel à ${adresse} ; l'état de l'envoi n'est pas connu.`, conseil: '' }
  }
}

/** Le libellé de la ligne ; l'état le suit en minuscule, sans second deux-points. */
const LIBELLE_EN_LISTE = "Lien d'activation : "

/**
 * La ligne entière de l'état de l'envoi, pour une demande validée dans « Demandes traitées » : la phrase se construit
 * ici, d'un seul tenant, jamais par collage dans la vue. Sans adresse (D3) : le serveur ne l'expose pas sur les lignes.
 * Sans date, aucune date n'est inventée ; un état hors contrat n'est jamais lu comme un envoi.
 */
export function envoiEnListe(envoi) {
  return LIBELLE_EN_LISTE + etatEnListe(envoi)
}

function etatEnListe(envoi) {
  const date = dateDe(envoi)
  switch (envoi?.etat ?? null) {
    case 'envoye':
      return date ? `envoyé le ${date}` : 'envoyé'
    case 'en_file':
      return "en file d'envoi"
    case 'echec':
      return date ? `échec de l'envoi le ${date}` : "échec de l'envoi"
    case null:
      return 'pas de courriel, lien remis à la main'
    default:
      return "état de l'envoi inconnu"
  }
}

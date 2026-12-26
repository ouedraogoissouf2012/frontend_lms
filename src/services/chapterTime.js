import { apiBaseUrl } from '@/constants/http'
import { useAuthStore } from '@/stores/auth'
import { endpoints } from '@/services/endpoints'

/**
 * Écriture du temps passé sur un chapitre, qui survit à la fermeture de l'onglet (#913 D1).
 *
 * `POST /chapters/{id}/time` crée la ligne `chapter_progress` de l'apprenant si elle manque, puis ajoute les
 * secondes (`ChapterTimeRecorder` côté serveur ; `time_spent_seconds` accepté dès 0). Cette ligne est la définition
 * d'un chapitre « ouvert » (décrochage, « ouvert par ») : une écriture à 0 s enregistre donc une ouverture.
 *
 * Même transport que la sortie de visio (`visioLeave.js`) : `fetch(..., { keepalive: true })` survit au
 * déchargement de la page (comme Beacon) tout en portant le Bearer que `auth:sanctum` exige. La requête est émise
 * de façon SYNCHRONE, sans attendre sa réponse : à `pagehide`, elle doit partir avant que la page ne soit détruite.
 * Un refus après l'émission n'est que journalisé : le temps n'est jamais une raison d'interrompre la lecture.
 *
 * @param {number|string} chapterId
 * @param {number} secondes - secondes entières, 0 pour une ouverture
 * @returns {boolean} true si la requête a été émise
 */
export function envoyerTempsDeChapitre(chapterId, secondes) {
  const token = useAuthStore().token
  if (!token) return false

  try {
    fetch(`${apiBaseUrl()}${endpoints.chapters.time(chapterId)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ time_spent_seconds: secondes }),
      keepalive: true
    }).catch((error) => {
      console.warn('[chapterTime] Temps du chapitre non écrit :', error?.message)
    })
    return true
  } catch (error) {
    console.warn('[chapterTime] Temps du chapitre non émis :', error?.message)
    return false
  }
}

/**
 * Configuration déclarative UNIQUE de la navigation (#104 / N1).
 *
 * Source de vérité du menu, extraite à l'identique du `menuSections` codé en dur dans
 * `src/components/layout/Sidebar.vue` (lignes 138-344, commit de référence). Objectif :
 * une seule définition réutilisée par la Sidebar (#N2) et la BottomNavigation (#N3),
 * supprimant la duplication (#25) et préparant le passage de Sidebar sous 300 lignes (#28).
 *
 * Ce module ne contient QUE des données pures (aucun Vue, aucun accès auth). Le filtrage
 * par rôle vit dans `@/composables/useNavigation` et réutilise `@/constants/roles` —
 * la logique de rôle n'est jamais réimplémentée ici.
 *
 * --- Fidélité au code source (aucune invention) ---
 * Le `menuSections` original calcule des drapeaux puis empile les items dans un ordre
 * précis avec des conditions (dont des négations `!isCoordinateur` et des `to` variables
 * selon le rôle). On reproduit EXACTEMENT ce comportement en pré-résolvant, pour chaque
 * item, l'ensemble des rôles CANONIQUES auxquels il apparaît :
 *   - isStudentRole  → [etudiant]
 *   - isTeacherRole  → [enseignant, coordinateur]   (isTeacher OU coordinateur)
 *   - isAdminRole    → [admin, coordinateur]         (isAdminScope ; supradmin sort en amont)
 *   - isCoordinateur → [coordinateur]
 *   - isSupradmin    → [supradmin]                   (menu minimal, retour anticipé)
 * Les `to` conditionnels du source (Dashboard, Paramètres) sont fidèlement éclatés en
 * deux entrées disjointes par rôle. L'ordre du tableau ci-dessous est tel que, pour
 * CHAQUE rôle, la sous-séquence filtrée reproduit l'ordre d'empilement d'origine.
 *
 * Le menu source est plat : aucun sous-menu (`children`) n'est défini. Le champ
 * `children` reste documenté et géré par le filtre (récursif) pour les évolutions #N2/#N3,
 * sans en inventer le contenu.
 */

import { ROLES } from '@/constants/roles'

/**
 * @typedef {Object} NavItem
 * @property {string} label    Libellé affiché.
 * @property {string} icon     Classe d'icône Font Awesome (ex. 'fa-home'), reprise telle quelle.
 * @property {string} [to]     Route cible (absente pour un simple groupe de `children`).
 * @property {string[]} roles  Rôles CANONIQUES (cf. `ROLES`) auxquels l'item est visible.
 * @property {NavItem[]} [children] Sous-items optionnels (filtrés récursivement par rôle).
 * @property {string} [capacite] Capacité serveur exigée en plus du rôle (#391), lue
 *           dans le store comme `meta.capacite` de la route (ex. 'peutInscrireLocalement').
 * @property {boolean} [barreDuBas] Icône de la barre du bas au téléphone (#860) ; le reste du menu va au menu ☰
 *           (`partagerPourLeTelephone`). Jamais sur une entrée soumise à une capacité : la barre est la même dans
 *           les deux volets (KLASSCI et autonome).
 */

/**
 * Au plus 5 icônes dans la barre du bas (#860) : à 390px, chacune garde une cible de 78px (≥ 44px).
 * @type {number}
 */
export const BARRE_DU_BAS_MAX = 5

const { ETUDIANT, ENSEIGNANT, COORDINATEUR, ADMIN, SUPRADMIN } = ROLES

/**
 * Menu déclaratif complet, dans l'ordre d'empilement du Sidebar source.
 * @type {ReadonlyArray<NavItem>}
 */
export const NAV_SECTIONS = Object.freeze([
  // --- Bloc Étudiant (isStudentRole) ---
  { icon: 'fa-home', label: 'Dashboard', to: '/student/dashboard', barreDuBas: true, roles: [ETUDIANT] },
  { icon: 'fa-book', label: 'Mes Cours', to: '/student/courses', barreDuBas: true, roles: [ETUDIANT] },
  // #391 : seulement si l'établissement tient sa propre liste (capacité serveur).
  { icon: 'fa-sign-in', label: 'Rejoindre une classe', to: '/student/rejoindre', roles: [ETUDIANT], capacite: 'peutInscrireLocalement' },
  // #335 : signer sa présence par le code de la séance ; même capacité (sans liste locale, l'émargement est ailleurs).
  { icon: 'fa-check-circle', label: 'Signer ma présence', to: '/student/emargement', roles: [ETUDIANT], capacite: 'peutInscrireLocalement' },
  // #687 : justifier ses absences ; même capacité (sans liste locale, les absences vivent ailleurs).
  { icon: 'fa-file-text-o', label: 'Mes absences', to: '/student/absences', roles: [ETUDIANT], capacite: 'peutInscrireLocalement' },
  { icon: 'fa-clock-o', label: 'Emploi du Temps', to: '/student/schedule', barreDuBas: true, roles: [ETUDIANT] },
  // #678 : le calendrier de l'année, à côté de l'emploi du temps de l'élève.
  { icon: 'fa-calendar-o', label: 'Calendrier de l’année', to: '/calendrier', roles: [ETUDIANT] },
  { icon: 'fa-edit', label: 'Évaluations', to: '/student/evaluations-list', barreDuBas: true, roles: [ETUDIANT] },
  { icon: 'fa-star', label: 'Mes Notes', to: '/student/grades', barreDuBas: true, roles: [ETUDIANT] },
  { icon: 'fa-comments', label: 'Forum', to: '/forum', roles: [ETUDIANT] },
  { icon: 'fa-cog', label: 'Paramètres', to: '/student/settings', roles: [ETUDIANT] },

  // --- Dashboard enseignant/admin (to conditionnel éclaté) ---
  { icon: 'fa-home', label: 'Dashboard', to: '/teacher/dashboard', barreDuBas: true, roles: [ENSEIGNANT] },
  // #858 : l'écran central de l'enseignant (créer une séance, démarrer la visio), juste après le tableau de bord.
  { icon: 'fa-video-camera', label: 'Mes séances', to: '/teacher/seances', barreDuBas: true, roles: [ENSEIGNANT] },
  { icon: 'fa-home', label: 'Dashboard', to: '/admin/dashboard', barreDuBas: true, roles: [COORDINATEUR, ADMIN] },

  // --- Bloc Enseignant (isTeacherRole) ---
  { icon: 'fa-calendar', label: 'Emploi du Temps', to: '/teacher/schedule', barreDuBas: true, roles: [ENSEIGNANT] },
  // #673 : la page où l'enseignant remplit ses disponibilités (les deux volets, aucune capacité).
  { icon: 'fa-calendar-check-o', label: 'Mes disponibilités', to: '/teacher/disponibilites', roles: [ENSEIGNANT] },
  { icon: 'fa-th-large', label: 'Mon Espace', to: '/teacher/hub', barreDuBas: true, roles: [ENSEIGNANT] },
  { icon: 'fa-edit', label: 'Évaluations', to: '/teacher/evaluations', barreDuBas: true, roles: [ENSEIGNANT] },
  // #688 : ses heures, tirées de la visio ; seulement si l'établissement tient sa propre liste.
  { icon: 'fa-clock-o', label: 'Mes heures', to: '/teacher/heures', roles: [ENSEIGNANT], capacite: 'peutInscrireLocalement' },
  { icon: 'fa-edit', label: 'Évaluations', to: '/coordinateur/evaluations', barreDuBas: true, roles: [COORDINATEUR] },

  // --- Bloc Admin (isAdminRole) ---
  { icon: 'fa-users', label: 'Utilisateurs', to: '/admin/users', barreDuBas: true, roles: [ADMIN] },
  // Coordinateur : hub admin restreint
  { icon: 'fa-building', label: 'Espace Admin', to: '/admin/hub', barreDuBas: true, roles: [COORDINATEUR] },
  { icon: 'fa-trophy', label: 'Résultats', to: '/admin/evaluations/results', barreDuBas: true, roles: [COORDINATEUR] },
  { icon: 'fa-calendar', label: 'Séances & Visio', to: '/coordinateur/seances', barreDuBas: true, roles: [COORDINATEUR] },
  // Admin/superAdmin complet (pas coordinateur)
  { icon: 'fa-building', label: 'Classes', to: '/admin/classes', barreDuBas: true, roles: [ADMIN] },
  { icon: 'fa-book', label: 'Matières', to: '/admin/matieres', roles: [ADMIN] },
  { icon: 'fa-user', label: 'Enseignants', to: '/admin/enseignants', roles: [ADMIN] },
  { icon: 'fa-calendar', label: 'Séances', to: '/admin/seances', barreDuBas: true, roles: [ADMIN] },
  { icon: 'fa-video-camera', label: 'Visioconférences', to: '/admin/visioconferences', barreDuBas: true, roles: [ADMIN] },
  { icon: 'fa-trophy', label: 'Résultats Évaluations', to: '/admin/evaluations/results', roles: [ADMIN] },
  { icon: 'fa-line-chart', label: 'Statistiques', to: '/admin/stats', roles: [ADMIN] },
  { icon: 'fa-flag', label: 'Sessions', to: '/admin/training-sessions', roles: [ADMIN, COORDINATEUR], capacite: 'peutGererCatalogueLocal' },
  // #676 : la grille hebdomadaire des classes, sous la même capacité que le catalogue.
  { icon: 'fa-table', label: 'Emplois du temps', to: '/admin/emplois-du-temps', roles: [ADMIN, COORDINATEUR], capacite: 'peutGererCatalogueLocal' },
  // #391 : seulement si l'établissement tient sa propre liste (capacité serveur).
  { icon: 'fa-key', label: "Classes et codes d'inscription", to: '/admin/enrolment-codes', roles: [ADMIN, COORDINATEUR], capacite: 'peutInscrireLocalement' },
  // #655 : le même écran d'import que l'enseignant, sous la même capacité.
  { icon: 'fa-upload', label: 'Import apprenants', to: '/admin/import', roles: [ADMIN, COORDINATEUR], capacite: 'peutInscrireLocalement' },
  // #688 : les heures des enseignants, sous la même capacité.
  { icon: 'fa-clock-o', label: 'Heures des enseignants', to: '/admin/heures-enseignants', roles: [ADMIN, COORDINATEUR], capacite: 'peutInscrireLocalement' },
  // #687 : la file des justificatifs d'absence, sous la même capacité.
  { icon: 'fa-file-text-o', label: 'Justificatifs', to: '/admin/justificatifs', roles: [ADMIN, COORDINATEUR], capacite: 'peutInscrireLocalement' },

  // --- Queue partagée enseignant/admin ---
  // #678 : le calendrier de l'année, pour le personnel (l'élève a la sienne, plus haut). Aucune capacité.
  { icon: 'fa-calendar-o', label: 'Calendrier de l’année', to: '/calendrier', roles: [ENSEIGNANT, COORDINATEUR, ADMIN] },
  { icon: 'fa-comments', label: 'Forum', to: '/forum', roles: [ENSEIGNANT, COORDINATEUR, ADMIN] },
  { icon: 'fa-history', label: 'Historique', to: '/attendance/seances', roles: [ENSEIGNANT, COORDINATEUR, ADMIN] },
  { icon: 'fa-cog', label: 'Paramètres', to: '/teacher/settings', roles: [ENSEIGNANT] },
  { icon: 'fa-cog', label: 'Paramètres', to: '/admin/settings', roles: [COORDINATEUR, ADMIN] },

  // --- Supradmin (menu minimal, retour anticipé d'origine) ---
  { icon: 'fa-university', label: 'Institutions', to: '/admin/institutions', barreDuBas: true, roles: [SUPRADMIN] },
  { icon: 'fa-inbox', label: 'Demandes', to: '/admin/school-requests', barreDuBas: true, roles: [SUPRADMIN] },
  { icon: 'fa-list-alt', label: 'Journal d’audit', to: '/admin/audit-log', barreDuBas: true, roles: [SUPRADMIN] },
])

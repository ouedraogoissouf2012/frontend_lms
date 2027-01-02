<?php

// #913 (F5a, lms_backend#1983) — prépare, dans la base de l'E2E, ce que le parcours e2e/parcours-fiche-de-classe-personnel.mjs
// lit ensuite par l'onglet « Programme » de la fiche de classe, vue du PERSONNEL : les chiffres de la fiche (clé
// `chiffres`), écrits comme le produit les écrit (fabriques du serveur ; modèle de tests/Concerns/PoseDesChiffresDeFiche
// côté serveur). Instants relatifs au jour du run, dans la plage par défaut de la fiche (de −8 à +4 semaines), les passés
// au moins 8 jours avant : jamais dans la semaine en cours.
//
// École créée depuis le LMS (jeu.json) : une classe NEUVE, « Fiche personnel E2E 913 », l'enseignant du jeu désigné en
// Mathématiques, quatre apprenants inscrits (actifs), un collègue. Séances : celle de l'enseignant, terminée, avec un
// enregistrement disponible (Awa présente et l'a ouvert ; Bakary absent et l'a ouvert ; Chantal absente ; Drissa
// excusé) ; celle du collègue, terminée (Awa présente) ; celle de l'enseignant à venir, rappels partis à Awa et Bakary,
// Chantal a coupé les siens. Évaluations en ligne : celle de l'enseignant (Awa corrigée 14/20, Bakary soumise), celle du
// collègue.
//
// École KLASSCI (jeu-klassci.json) : la classe de l'enseignant KLASSCI, par son miroir (les connexions des parcours
// précédents l'ont créé) ; une séance passée de CET enseignant (`klassci_enseignant_id` du jeu). Aucune présence : le
// LMS n'en lit aucune dans ce volet.
//
// Rien n'est écrit si l'un des prérequis manque : le script s'arrête en le nommant (le parcours est alors ROUGE).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <jeu-klassci.json> <fichier de sortie json>

use App\Enums\ConsentPurpose;
use App\Models\Chapter;
use App\Models\Classe;
use App\Models\Consent;
use App\Models\Evaluation;
use App\Models\EvaluationQuestion;
use App\Models\EvaluationSubmission;
use App\Models\Institution;
use App\Models\Lesson;
use App\Models\Matiere;
use App\Models\Seance;
use App\Models\SeanceRecording;
use App\Models\User;
use App\Services\Catalogue\LocalClasseMatiereLinker;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

[$script, $back, $fichierJeu, $fichierJeuKlassci, $fichierSortie] = array_pad($argv, 5, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu)
    || ! is_string($fichierJeuKlassci) || ! is_file($fichierJeuKlassci) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[fiche-personnel] usage : php fiche-de-classe-personnel.php <back> <jeu.json> <jeu-klassci.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[fiche-personnel] REFUS : APP_ENV=production\n");
    exit(1);
}

function arreter(string $raison): never
{
    fwrite(STDERR, "[fiche-personnel] {$raison}\n");
    exit(1);
}

function ecole(array $jeu): Institution
{
    $ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();

    return $ecole instanceof Institution ? $ecole : arreter('école introuvable : '.($jeu['slug'] ?? '?'));
}

function compte(Institution $ecole, string $email): User
{
    $compte = User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('email', $email)->first();

    return $compte instanceof User ? $compte : arreter("compte introuvable dans {$ecole->slug} : {$email}");
}

/** Le jour du run, à une heure UTC fixe : aucune dépendance à l'heure où le pas tourne. */
function instant(int $jours, int $heure): Carbon
{
    return Carbon::now('UTC')->startOfDay()->addDays($jours)->setTime($heure, 0);
}

/** Un compte neuf de l'école, sans identité KLASSCI. */
function membre(Institution $ecole, string $role, string $nom): User
{
    return User::factory()->create([
        'institution_id' => $ecole->id, 'role' => $role, 'name' => $nom,
        'klassci_token' => null, 'klassci_id' => null, 'klassci_enseignant_id' => null,
    ]);
}

/** Une ligne de présence, comme l'appel l'écrit (`mark` : null, `absent`, `excused`). */
function presence(Seance $seance, User $eleve, ?string $marque, ?string $statut): void
{
    DB::table('esbtp_attendance')->insert([
        'seance_id' => $seance->id, 'user_id' => $eleve->id, 'institution_id' => $seance->institution_id,
        'mark' => $marque, 'status' => $statut, 'created_at' => now(), 'updated_at' => now(),
    ]);
}

/** La première ouverture d'un chapitre (la définition d'« ouvert » du LMS). */
function ouverture(Chapter $chapitre, User $eleve, Carbon $le): void
{
    DB::table('chapter_progress')->insert([
        'user_id' => $eleve->id, 'chapter_id' => $chapitre->id, 'institution_id' => $chapitre->institution_id,
        'time_spent_seconds' => 0, 'created_at' => $le, 'updated_at' => $le,
    ]);
}

/** Un enregistrement prêt et diffusable (son lanceur a accordé Diffusion et Réutilisation), chapitre d'une leçon publiée. */
function enregistrement(Institution $ecole, Classe $classe, Matiere $matiere, User $formateur, Seance $seance): Chapter
{
    $lecon = Lesson::factory()->published()->create([
        'institution_id' => $ecole->id, 'classe_id' => $classe->id, 'matiere_id' => $matiere->id, 'enseignant_id' => $formateur->id,
        'title' => 'Enregistrements E2E 913 : fiche du personnel',
    ]);
    $chapitre = Chapter::factory()->create([
        'lesson_id' => $lecon->id, 'institution_id' => $ecole->id, 'matiere_id' => $matiere->id, 'enseignant_id' => $formateur->id,
        'order' => 1, 'title' => 'Enregistrement E2E 913 : fiche du personnel', 'content_type' => 'video',
    ]);
    $lanceur = membre($ecole, 'enseignant', 'Lanceur consentant E2E 913 personnel');
    foreach ([ConsentPurpose::Diffusion, ConsentPurpose::Reutilisation] as $finalite) {
        Consent::query()->create([
            'institution_id' => $ecole->id, 'user_id' => $lanceur->id, 'seance_id' => null, 'purpose' => $finalite,
            'granted' => true, 'granted_at' => now()->subYear(), 'revoked_at' => null, 'actor_user_id' => $lanceur->id,
        ]);
    }
    SeanceRecording::factory()->forSeance($seance)->ready()->create([
        'lesson_id' => $lecon->id, 'chapter_id' => $chapitre->id, 'started_by_user_id' => $lanceur->id, 'started_at' => $seance->date_seance,
    ]);

    return $chapitre;
}

/** Une évaluation en ligne publiée, d'un AUTEUR donné (la règle `AuteurDeLEvaluation` du serveur). */
function evaluation(Institution $ecole, Classe $classe, Matiere $matiere, User $auteur, string $titre, Carbon $ouverture): Evaluation
{
    $evaluation = Evaluation::factory()->create([
        'institution_id' => $ecole->id, 'titre' => $titre, 'matiere_nom' => $matiere->libelle, 'enseignant_id' => $auteur->id,
        'classe_id' => $classe->id, 'klassci_classe_id' => null, 'matiere_id' => null, 'klassci_matiere_id' => null,
        'klassci_evaluation_id' => null, 'klassci_enseignant_id' => null, 'is_published' => true, 'is_online' => true,
        'status' => 'planifiee', 'show_results' => true, 'date_evaluation' => $ouverture, 'deadline_at' => null,
        'duree_minutes' => 60, 'coefficient' => 2,
    ]);
    EvaluationQuestion::factory()->create([
        'evaluation_id' => $evaluation->id, 'institution_id' => $ecole->id, 'type' => 'qcm', 'options' => ['a', 'b'], 'correct_answers' => ['a'],
    ]);

    return $evaluation;
}

function copie(Evaluation $evaluation, User $eleve, string $statut, ?float $note): void
{
    EvaluationSubmission::factory()->create([
        'evaluation_id' => $evaluation->id, 'institution_id' => $evaluation->institution_id, 'student_id' => $eleve->id,
        'klassci_etudiant_id' => null, 'attempt' => 1, 'status' => $statut, 'feedback' => null,
        'submitted_at' => now()->subDays(9), 'note_sur_20' => $note,
    ]);
}

// ---------------------------------------------------------------- École créée depuis le LMS
$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = ecole($jeu);
app(TenantManager::class)->set($ecole);
$formateur = compte($ecole, $jeu['comptes']['enseignant'] ?? '');
compte($ecole, $jeu['comptes']['admin'] ?? '');
$matiere = Matiere::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->find($jeu['matieres'][0] ?? 0);
if (! $matiere instanceof Matiere) {
    arreter('matière du jeu introuvable');
}
if (Classe::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('code', 'E2E-913-PERSONNEL')->exists()) {
    arreter('classe E2E-913-PERSONNEL déjà montée : base déjà jouée');
}
$classe = Classe::query()->withoutGlobalScopes()->create([
    'institution_id' => $ecole->id, 'libelle' => 'Fiche personnel E2E 913', 'code' => 'E2E-913-PERSONNEL', 'effectif' => 30,
]);
app(LocalClasseMatiereLinker::class)->rattacher((int) $classe->id, (int) $matiere->id, (int) $formateur->id);
$eleves = [];
foreach (['awa' => 'Awa Présente E2E', 'bakary' => 'Bakary Absent E2E', 'chantal' => 'Chantal Absente E2E', 'drissa' => 'Drissa Excusé E2E'] as $cle => $nom) {
    $eleves[$cle] = membre($ecole, 'etudiant', $nom);
    DB::table('classe_etudiant')->insert([
        'classe_id' => $classe->id, 'user_id' => $eleves[$cle]->id, 'institution_id' => $ecole->id, 'statut' => 'actif',
        'date_inscription' => now()->toDateString(), 'created_at' => now(), 'updated_at' => now(),
    ]);
}
$collegue = membre($ecole, 'enseignant', 'Collègue E2E 913');

$seance = static fn (string $titre, Carbon $debut, User $qui): Seance => Seance::factory()->forInstitution($ecole)->create([
    'titre' => $titre, 'matiere_nom' => $matiere->libelle, 'enseignant_nom' => $qui->name,
    'date_seance' => $debut, 'fin_seance' => $debut->copy()->addHours(2),
    'classe_id' => $classe->id, 'matiere_id' => $matiere->id, 'responsable_id' => $qui->id, 'created_by' => $qui->id,
    'klassci_classe_id' => null, 'klassci_seance_id' => null, 'klassci_matiere_id' => null, 'klassci_enseignant_id' => null,
]);

$sienne = $seance('Fiche personnel E2E 913 : séance de l’enseignant', instant(-10, 9), $formateur);
presence($sienne, $eleves['awa'], null, 'connected');
presence($sienne, $eleves['bakary'], 'absent', null);
presence($sienne, $eleves['chantal'], 'absent', null);
presence($sienne, $eleves['drissa'], 'excused', null);
$chapitre = enregistrement($ecole, $classe, $matiere, $formateur, $sienne);
ouverture($chapitre, $eleves['awa'], instant(-10, 14));
ouverture($chapitre, $eleves['bakary'], instant(-9, 12));

$duCollegue = $seance('Fiche personnel E2E 913 : séance du collègue', instant(-9, 9), $collegue);
presence($duCollegue, $eleves['awa'], null, 'connected');

$aVenir = $seance('Fiche personnel E2E 913 : séance à venir', instant(2, 10), $formateur);
foreach (['awa', 'bakary'] as $cle) {
    DB::table('envois_de_rappel')->insert([
        'institution_id' => $ecole->id, 'seance_id' => $aVenir->id, 'user_id' => $eleves[$cle]->id, 'palier_minutes' => 1440,
        'debut_vise' => $aVenir->date_seance, 'etat' => 'envoye', 'motif' => null,
        'created_at' => instant(0, 0), 'updated_at' => instant(0, 0),
    ]);
}
DB::table('preferences_de_notification')->insert([
    'institution_id' => $ecole->id, 'user_id' => $eleves['chantal']->id, 'rappels_de_seance' => false,
    'created_at' => now(), 'updated_at' => now(),
]);

$evSienne = evaluation($ecole, $classe, $matiere, $formateur, 'Fiche personnel E2E 913 : évaluation de l’enseignant', instant(-10, 8));
copie($evSienne, $eleves['awa'], 'corrige', 14.0);
copie($evSienne, $eleves['bakary'], 'soumis', null);
$evCollegue = evaluation($ecole, $classe, $matiere, $collegue, 'Fiche personnel E2E 913 : évaluation du collègue', instant(-9, 8));

$lms = [
    'slug' => $ecole->slug,
    'classe' => ['id' => $classe->id, 'libelle' => $classe->libelle, 'effectif' => count($eleves)],
    'seances' => [
        'sienne' => ['id' => $sienne->id, 'titre' => $sienne->titre],
        'collegue' => ['id' => $duCollegue->id, 'titre' => $duCollegue->titre],
        'a_venir' => ['id' => $aVenir->id, 'titre' => $aVenir->titre],
    ],
    'evaluations' => [
        'sienne' => ['id' => $evSienne->id, 'titre' => $evSienne->titre],
        'collegue' => ['id' => $evCollegue->id, 'titre' => $evCollegue->titre],
    ],
    'eleves' => array_map(static fn (User $e): string => $e->name, $eleves),
];
app(TenantManager::class)->reset();

// ---------------------------------------------------------------- École KLASSCI
$jeuK = json_decode((string) file_get_contents($fichierJeuKlassci), true);
$ecoleK = ecole($jeuK);
app(TenantManager::class)->set($ecoleK);
$enseignantK = compte($ecoleK, $jeuK['comptes']['enseignant'] ?? '');
$identite = (int) ($jeuK['classes'][0] ?? 0);
$locK = Classe::localIdForKlassciId($identite, (int) $ecoleK->id);
$classeK = $locK === null ? null : Classe::query()->withoutGlobalScopes()->where('institution_id', $ecoleK->id)->find($locK);
if (! $classeK instanceof Classe) {
    arreter("miroir de la classe KLASSCI {$identite} absent : aucune connexion avant ce pas ?");
}
$identiteEnseignant = (int) $enseignantK->klassci_enseignant_id;
if ($identiteEnseignant <= 0) {
    arreter("l'enseignant KLASSCI n'a pas d'identité d'enseignant (klassci_enseignant_id) : aucune connexion avant ce pas ?");
}
$passeeK = Seance::factory()->forInstitution($ecoleK)->create([
    'titre' => 'Fiche K personnel E2E 913 : séance passée', 'matiere_nom' => 'Mathématiques E2E 913', 'enseignant_nom' => $enseignantK->name,
    'date_seance' => instant(-9, 14), 'fin_seance' => instant(-9, 16),
    'classe_id' => null, 'matiere_id' => null, 'responsable_id' => null, 'created_by' => null,
    'klassci_classe_id' => $identite, 'klassci_seance_id' => 9913101, 'klassci_matiere_id' => 9201, 'klassci_enseignant_id' => $identiteEnseignant,
]);
$klassci = [
    'slug' => $ecoleK->slug,
    'classe' => ['id' => $identite, 'libelle' => $classeK->libelle],
    'seances' => ['passee' => ['id' => 9913101, 'titre' => $passeeK->titre]],
];
app(TenantManager::class)->reset();

file_put_contents($fichierSortie, json_encode(['lms' => $lms, 'klassci' => $klassci], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
fwrite(STDOUT, '[fiche-personnel] préparé : '.json_encode(['lms' => $lms['classe'], 'klassci' => $klassci['classe']], JSON_UNESCAPED_UNICODE)."\n");

<?php

// #913 (F3, lms_backend#1975) — prépare, dans la base de l'E2E, ce que le parcours e2e/parcours-fiche-de-classe.mjs lit
// ensuite par l'écran : une classe au programme dans CHAQUE volet, écrite comme le produit l'écrit (fabriques et
// services du serveur, modèle de tests/Concerns/ConstruitUneFicheDeClasse côté serveur). Instants relatifs au jour du
// run, tous dans la plage par défaut de la fiche (de −8 à +4 semaines), les passés au moins 8 jours avant : jamais dans
// la semaine en cours.
//
// École créée depuis le LMS (jeu.json) : une classe NEUVE, « Fiche de classe E2E 913 », où l'apprenant du jeu est
// inscrit (actif) et l'enseignant du jeu désigné en Mathématiques. Séances : suivie (présent) avec un enregistrement
// disponible ; manquée (aucune présence) avec un enregistrement disponible ; suivie dont l'enregistrement est NON
// DIFFUSÉ (son lanceur n'a donné aucun consentement) ; facultative non suivie ; à venir. Évaluations en ligne : une
// manquée (fermée, sans copie), une à venir. Chaque enregistrement est le 2e chapitre d'une leçon publiée de la classe :
// le lien direct doit ouvrir CE chapitre, jamais le premier.
//
// École KLASSCI (jeu-klassci.json) : la classe de l'apprenant KLASSCI, par son miroir (la connexion des parcours
// précédents l'a créé) ; une séance passée, une à venir (miroir : `klassci_classe_id`, `klassci_seance_id`), et une
// évaluation manquée. Aucune présence : le LMS n'en lit aucune dans ce volet.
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
use App\Models\Institution;
use App\Models\Lesson;
use App\Models\Matiere;
use App\Models\Seance;
use App\Models\SeanceRecording;
use App\Models\User;
use App\Models\UserClass;
use App\Services\Catalogue\LocalClasseMatiereLinker;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

[$script, $back, $fichierJeu, $fichierJeuKlassci, $fichierSortie] = array_pad($argv, 5, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu)
    || ! is_string($fichierJeuKlassci) || ! is_file($fichierJeuKlassci) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[fiche-de-classe] usage : php fiche-de-classe.php <back> <jeu.json> <jeu-klassci.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[fiche-de-classe] REFUS : APP_ENV=production\n");
    exit(1);
}

function arreter(string $raison): never
{
    fwrite(STDERR, "[fiche-de-classe] {$raison}\n");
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

/** @param array<string, mixed> $champs */
function seance(Institution $ecole, array $champs): Seance
{
    return Seance::factory()->forInstitution($ecole)->create($champs);
}

/** Un enregistrement prêt, 2e chapitre d'une leçon publiée de la classe ; `null` pour le lanceur qui a consenti. */
function enregistrement(Institution $ecole, Classe $classe, Matiere $matiere, User $formateur, Seance $seance, User $lanceur, string $nom): array
{
    $lecon = Lesson::factory()->published()->create([
        'institution_id' => $ecole->id, 'classe_id' => $classe->id, 'matiere_id' => $matiere->id, 'enseignant_id' => $formateur->id,
        'title' => "Enregistrements E2E 913 : {$nom}",
    ]);
    $chapitre = static fn (int $ordre, string $titre, string $type): Chapter => Chapter::factory()->create([
        'lesson_id' => $lecon->id, 'institution_id' => $ecole->id, 'matiere_id' => $matiere->id, 'enseignant_id' => $formateur->id,
        'order' => $ordre, 'title' => $titre, 'content_type' => $type,
    ]);
    $chapitre(1, "Introduction E2E 913 : {$nom}", 'text');
    $cible = $chapitre(2, "Enregistrement E2E 913 : {$nom}", 'video');
    SeanceRecording::factory()->forSeance($seance)->ready()->create([
        'lesson_id' => $lecon->id, 'chapter_id' => $cible->id, 'started_by_user_id' => $lanceur->id, 'started_at' => $seance->date_seance,
    ]);

    return ['lecon' => $lecon->id, 'chapitre' => $cible->id, 'chapitre_titre' => $cible->title];
}

function lanceur(Institution $ecole, string $nom, bool $consent): User
{
    $lanceur = User::factory()->create([
        'institution_id' => $ecole->id, 'role' => 'enseignant', 'name' => $nom,
        'klassci_token' => null, 'klassci_id' => null, 'klassci_enseignant_id' => null,
    ]);
    foreach ($consent ? [ConsentPurpose::Diffusion, ConsentPurpose::Reutilisation] : [] as $finalite) {
        Consent::query()->create([
            'institution_id' => $ecole->id, 'user_id' => $lanceur->id, 'seance_id' => null, 'purpose' => $finalite,
            'granted' => true, 'granted_at' => now()->subYear(), 'revoked_at' => null, 'actor_user_id' => $lanceur->id,
        ]);
    }

    return $lanceur;
}

/** @param array<string, mixed> $champs */
function evaluation(Institution $ecole, array $champs): Evaluation
{
    $evaluation = Evaluation::factory()->create(array_merge([
        'institution_id' => $ecole->id, 'matiere_id' => null, 'klassci_matiere_id' => null, 'klassci_evaluation_id' => null,
        'klassci_enseignant_id' => null, 'is_published' => true, 'is_online' => true, 'status' => 'planifiee', 'show_results' => true,
        'deadline_at' => null, 'duree_minutes' => 60, 'coefficient' => 2,
    ], $champs));
    EvaluationQuestion::factory()->create([
        'evaluation_id' => $evaluation->id, 'institution_id' => $ecole->id, 'type' => 'qcm', 'options' => ['a', 'b'], 'correct_answers' => ['a'],
    ]);

    return $evaluation;
}

// ---------------------------------------------------------------- École créée depuis le LMS
$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = ecole($jeu);
app(TenantManager::class)->set($ecole);
$apprenant = compte($ecole, $jeu['comptes']['etudiant'] ?? '');
$formateur = compte($ecole, $jeu['comptes']['enseignant'] ?? '');
$matiere = Matiere::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->find($jeu['matieres'][0] ?? 0);
if (! $matiere instanceof Matiere) {
    arreter('matière du jeu introuvable');
}
if (Classe::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('code', 'E2E-913-FICHE')->exists()) {
    arreter('classe E2E-913-FICHE déjà montée : base déjà jouée');
}
$classe = Classe::query()->withoutGlobalScopes()->create([
    'institution_id' => $ecole->id, 'libelle' => 'Fiche de classe E2E 913', 'code' => 'E2E-913-FICHE', 'effectif' => 30,
]);
app(LocalClasseMatiereLinker::class)->rattacher((int) $classe->id, (int) $matiere->id, (int) $formateur->id);
DB::table('classe_etudiant')->insert([
    'classe_id' => $classe->id, 'user_id' => $apprenant->id, 'institution_id' => $ecole->id, 'statut' => 'actif',
    'date_inscription' => now()->toDateString(), 'created_at' => now(), 'updated_at' => now(),
]);

$locale = static fn (string $titre, Carbon $debut, int $heures, array $plus = []): Seance => seance($ecole, array_merge([
    'titre' => $titre, 'matiere_nom' => $matiere->libelle, 'enseignant_nom' => $formateur->name,
    'date_seance' => $debut, 'fin_seance' => $debut->copy()->addHours($heures),
    'classe_id' => $classe->id, 'matiere_id' => $matiere->id, 'responsable_id' => $formateur->id, 'created_by' => $formateur->id,
    'klassci_classe_id' => null, 'klassci_seance_id' => null, 'klassci_matiere_id' => null, 'klassci_enseignant_id' => null,
], $plus));
$present = static fn (Seance $s) => DB::table('esbtp_attendance')->insert([
    'seance_id' => $s->id, 'user_id' => $apprenant->id, 'institution_id' => $ecole->id, 'mark' => null, 'status' => 'connected',
    'created_at' => now(), 'updated_at' => now(),
]);
$consentant = lanceur($ecole, 'Lanceur consentant E2E 913', true);
$sansConsentement = lanceur($ecole, 'Lanceur sans consentement E2E 913', false);

$suivie = $locale('Fiche E2E 913 : séance suivie', instant(-10, 9), 2);
$present($suivie);
$manquee = $locale('Fiche E2E 913 : séance manquée', instant(-9, 9), 2);
$nonDiffusee = $locale('Fiche E2E 913 : séance non diffusée', instant(-8, 9), 2);
$present($nonDiffusee);
$facultative = $locale('Fiche E2E 913 : permanence facultative', instant(-8, 14), 1, ['facultative' => true]);
$aVenir = $locale('Fiche E2E 913 : séance à venir', instant(2, 10), 2);

$lms = [
    'slug' => $ecole->slug,
    'classe' => ['id' => $classe->id, 'libelle' => $classe->libelle],
    'seances' => [
        'suivie' => ['id' => $suivie->id, 'titre' => $suivie->titre, ...enregistrement($ecole, $classe, $matiere, $formateur, $suivie, $consentant, 'séance suivie')],
        'manquee' => ['id' => $manquee->id, 'titre' => $manquee->titre, ...enregistrement($ecole, $classe, $matiere, $formateur, $manquee, $consentant, 'séance manquée')],
        'non_diffusee' => ['id' => $nonDiffusee->id, 'titre' => $nonDiffusee->titre, ...enregistrement($ecole, $classe, $matiere, $formateur, $nonDiffusee, $sansConsentement, 'séance non diffusée')],
        'facultative' => ['id' => $facultative->id, 'titre' => $facultative->titre],
        'a_venir' => ['id' => $aVenir->id, 'titre' => $aVenir->titre],
    ],
    'evaluations' => [],
];
foreach (['manquee' => [-10, 'Fiche E2E 913 : évaluation manquée'], 'a_venir' => [3, 'Fiche E2E 913 : évaluation à venir']] as $cle => [$jours, $titre]) {
    $ev = evaluation($ecole, ['titre' => $titre, 'matiere_nom' => $matiere->libelle, 'classe_id' => $classe->id, 'klassci_classe_id' => null, 'date_evaluation' => instant($jours, 8)]);
    $lms['evaluations'][$cle] = ['id' => $ev->id, 'titre' => $ev->titre];
}
app(TenantManager::class)->reset();

// ---------------------------------------------------------------- École KLASSCI
$jeuK = json_decode((string) file_get_contents($fichierJeuKlassci), true);
$ecoleK = ecole($jeuK);
app(TenantManager::class)->set($ecoleK);
$apprenantK = compte($ecoleK, $jeuK['comptes']['etudiant'] ?? '');
$identite = (int) ($jeuK['classes'][0] ?? 0);
$locK = Classe::localIdForKlassciId($identite, (int) $ecoleK->id);
$classeK = $locK === null ? null : Classe::query()->withoutGlobalScopes()->where('institution_id', $ecoleK->id)->find($locK);
if (! $classeK instanceof Classe) {
    arreter("miroir de la classe KLASSCI {$identite} absent : aucune connexion de l'apprenant KLASSCI avant ce pas ?");
}
if (! UserClass::query()->withoutGlobalScopes()->where('user_id', $apprenantK->id)->where('klassci_classe_id', $identite)->exists()) {
    arreter("l'apprenant KLASSCI n'est pas inscrit (miroir user_classes) dans la classe {$identite}");
}
$miroir = static fn (string $titre, Carbon $debut, int $identiteSeance): Seance => seance($ecoleK, [
    'titre' => $titre, 'matiere_nom' => 'Mathématiques E2E 913', 'enseignant_nom' => 'Enseignant K E2E',
    'date_seance' => $debut, 'fin_seance' => $debut->copy()->addHours(2),
    'classe_id' => null, 'matiere_id' => null, 'responsable_id' => null, 'created_by' => null,
    'klassci_classe_id' => $identite, 'klassci_seance_id' => $identiteSeance, 'klassci_matiere_id' => 9201, 'klassci_enseignant_id' => 9401,
]);
$passeeK = $miroir('Fiche K E2E 913 : séance passée', instant(-9, 9), 9913001);
$aVenirK = $miroir('Fiche K E2E 913 : séance à venir', instant(2, 10), 9913002);
$evK = evaluation($ecoleK, ['titre' => 'Fiche K E2E 913 : évaluation manquée', 'matiere_nom' => 'Mathématiques E2E 913', 'classe_id' => null, 'klassci_classe_id' => $identite, 'date_evaluation' => instant(-10, 8)]);
$klassci = [
    'slug' => $ecoleK->slug,
    'classe' => ['id' => $identite, 'libelle' => $classeK->libelle],
    'seances' => [
        'passee' => ['id' => 9913001, 'titre' => $passeeK->titre],
        'a_venir' => ['id' => 9913002, 'titre' => $aVenirK->titre],
    ],
    'evaluations' => ['manquee' => ['id' => $evK->id, 'titre' => $evK->titre]],
];
app(TenantManager::class)->reset();

file_put_contents($fichierSortie, json_encode(['lms' => $lms, 'klassci' => $klassci], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
fwrite(STDOUT, '[fiche-de-classe] préparé : '.json_encode(['lms' => $lms['classe'], 'klassci' => $klassci['classe']], JSON_UNESCAPED_UNICODE)."\n");

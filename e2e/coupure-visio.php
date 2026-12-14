<?php

// #816 (écran de lms_backend#1903) — monte, dans la base de l'E2E, une séance de l'enseignant 1 dont la visio est EN
// COURS, pour l'élève 1 du jeu ; puis, à la demande du parcours, joue côté serveur ce qui interrompt sa présence.
//
// Actions (une par appel) :
// - `monter` : la séance (début il y a 7 min, visio active), écrite dans le fichier de sortie. L'élève y entre par le
//   chemin du produit (sa fiche, « Rejoindre le cours ») : sa participation est celle que `join` écrit ;
// - `couper <id>` : la participation ouverte de l'élève est fermée par le service du produit
//   (`AttendanceLifecycleService::disconnect`), comme le détecteur d'inactivité la ferme (lms_backend#1886) ;
// - `terminer <id>` : la visio est close par le service du produit (`SeanceClosingService::close`, comme quand
//   l'enseignant est parti) : la visio passe terminée ET les participations ouvertes sont fermées ;
// - `sessions <id>` : les sessions de présence de l'élève, c'est-à-dire ses intervalles `connexions_visio` (#1885 :
//   une ligne de présence par élève et par séance, un intervalle par session), et ceux encore ouverts (JSON).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json> <action> [<id de séance>]

use App\Models\ConnexionVisio;
use App\Models\ESBTPAttendance;
use App\Models\Institution;
use App\Models\Seance;
use App\Models\User;
use App\Services\Seances\AutoClose\SeanceClosingService;
use App\Services\TenantManager;
use App\Services\Visio\AttendanceLifecycleService;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie, $action, $id] = array_pad($argv, 6, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu)
    || ! is_string($fichierSortie) || ! in_array($action, ['monter', 'couper', 'terminer', 'sessions'], true)) {
    fwrite(STDERR, "[coupure-visio] usage : php coupure-visio.php <back> <jeu.json> <sortie.json> <monter|couper|terminer|sessions> [<id>]\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[coupure-visio] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$eleve = User::query()->where('email', $jeu['comptes']['etudiant'] ?? '')->first();
if (! $ecole instanceof Institution || ! $eleve instanceof User) {
    fwrite(STDERR, "[coupure-visio] école ou élève introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

if ($action === 'monter') {
    $modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
    if (! $modele instanceof Seance) {
        fwrite(STDERR, "[coupure-visio] séance modèle introuvable dans le jeu\n");
        exit(1);
    }
    $debut = now()->subMinutes(7)->startOfMinute();
    $seance = $modele->replicate();
    $seance->forceFill([
        'titre' => 'Coupure visio E2E',
        'date_seance' => $debut,
        'fin_seance' => $debut->copy()->addMinutes(60),
        'visio_enabled' => true,
        'visio_active' => true,
        'visio_status' => 'active',
        'visio_started_at' => $debut,
        'visio_ended_at' => null,
        'presences_consignees_at' => null,
    ])->save();
    $seance->forceFill(['visio_room_id' => 'lms_e2e_coupure_'.$seance->id])->save();

    $sortie = ['id' => $seance->id, 'debut' => $debut->format('H:i'), 'eleve' => $eleve->email];
    file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
    fwrite(STDOUT, "[coupure-visio] séance {$seance->id} montée, visio en cours depuis {$sortie['debut']}\n");
    exit(0);
}

$seance = Seance::query()->find((int) $id);
if (! $seance instanceof Seance) {
    fwrite(STDERR, "[coupure-visio] séance {$id} introuvable\n");
    exit(1);
}

if ($action === 'couper') {
    $ouvertes = ESBTPAttendance::query()->where('seance_id', $seance->id)->where('user_id', $eleve->id)->where('status', 'connected')->get();
    foreach ($ouvertes as $attendance) {
        app(AttendanceLifecycleService::class)->disconnect($attendance, $attendance->last_seen_at);
    }
    fwrite(STDOUT, json_encode(['coupees' => $ouvertes->count()])."\n");
    exit($ouvertes->isEmpty() ? 1 : 0);
}

if ($action === 'terminer') {
    app(SeanceClosingService::class)->close($seance, 'teacher_disconnected', now());
    fwrite(STDOUT, json_encode(['terminee' => $seance->id])."\n");
    exit(0);
}

$intervalles = fn () => ConnexionVisio::query()->where('seance_id', $seance->id)->where('user_id', $eleve->id);
fwrite(STDOUT, json_encode([
    'sessions' => $intervalles()->count(),
    'ouvertes' => $intervalles()->whereNull('sortie_at')->count(),
])."\n");

<?php

// #797 (écran de lms_backend#1885 lot 2) — monte, dans la base de l'E2E, une séance TERMINÉE de l'enseignant 1, dont
// la visio a eu lieu, pour capturer l'appel pré-rempli par le temps cumulé en visio.
//
// La visio réelle (Jitsi) ne se joue pas dans l'E2E : les connexions sont des DONNÉES FICTIVES, posées comme le
// produit les laisse (une ligne `esbtp_attendance` déconnectée et ses intervalles `connexions_visio`, #1885 lot 1).
// La marque manuelle passe, elle, par le service du produit (`SaisieDeLAppel::saisir`).
//
// Visio de 60 min, terminée il y a 10 min : la finalisation (30 min de grâce) ne l'a pas encore consignée, l'appel
// arrive donc PRÉ-REMPLI. Seuil de l'école : celui par défaut (50 %).
// - Eleve 1 : toute la visio → présent, 100 % ;
// - Eleve 2 : entré 12 min après le démarrage → en retard, 80 % ;
// - Eleve 3 : 20 min → absent, 33 %, alors qu'il s'est connecté ;
// - Eleve 4 : jamais connecté, marqué « Excusé » à la main par l'enseignant.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Enums\AttendanceMark;
use App\Models\ConnexionVisio;
use App\Models\ESBTPAttendance;
use App\Models\Institution;
use App\Models\Seance;
use App\Models\User;
use App\Services\Attendances\Appel\SaisieDeLAppel;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[appel-prerempli] usage : php appel-prerempli.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[appel-prerempli] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
$enseignant = User::query()->where('email', $jeu['comptes']['enseignant'] ?? '')->first();
if (! $ecole instanceof Institution || ! $modele instanceof Seance || ! $enseignant instanceof User) {
    fwrite(STDERR, "[appel-prerempli] école, séance modèle ou enseignant introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$debut = now()->subMinutes(70)->startOfMinute();
$fin = $debut->copy()->addMinutes(60);
// La séance du jeu (même classe, même matière, même auteur), reportée dans le passé, visio terminée.
$seance = $modele->replicate();
$seance->forceFill([
    'titre' => 'Appel pre-rempli E2E',
    'date_seance' => $debut,
    'fin_seance' => $fin,
    'visio_enabled' => true,
    'visio_active' => false,
    'visio_status' => 'terminee',
    // Le compteur de la carte, comme une vraie visio le laisse : trois élèves sont venus.
    'visio_participants_count' => 3,
    'visio_started_at' => $debut,
    'visio_ended_at' => $fin,
])->save();

$connexions = [
    'eleve1@e2e.test' => [0, 60],
    'eleve2@e2e.test' => [12, 60],
    'eleve3@e2e.test' => [0, 20],
];
foreach ($connexions as $email => [$entree, $sortie]) {
    $eleve = User::query()->where('email', $email)->firstOrFail();
    $ligne = new ESBTPAttendance;
    $ligne->forceFill([
        'seance_id' => $seance->id,
        'user_id' => $eleve->id,
        'institution_id' => $ecole->id,
        'nom' => $eleve->name,
        'email' => $eleve->email,
        'status' => 'disconnected',
        'joined_at' => $debut->copy()->addMinutes($entree),
        'left_at' => $debut->copy()->addMinutes($sortie),
        'duration_minutes' => $sortie - $entree,
    ])->save();
    ConnexionVisio::query()->create([
        'institution_id' => $ecole->id,
        'seance_id' => $seance->id,
        'user_id' => $eleve->id,
        'entree_at' => $debut->copy()->addMinutes($entree),
        'sortie_at' => $debut->copy()->addMinutes($sortie),
    ]);
}

$eleve4 = User::query()->where('email', 'eleve4@e2e.test')->firstOrFail();
app(SaisieDeLAppel::class)->saisir($seance->id, $enseignant, [['user_id' => $eleve4->id, 'mark' => AttendanceMark::Excused]]);

file_put_contents($fichierSortie, json_encode(['seance' => $seance->id, 'titre' => $seance->titre], JSON_PRETTY_PRINT));
fwrite(STDOUT, "[appel-prerempli] séance {$seance->id} montée\n");

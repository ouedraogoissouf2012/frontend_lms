<?php

// #897 — monte, dans la base de l'E2E, une visio EN COURS de l'enseignant 1, jouée aux deux tailles d'écran, et ce que
// la salle du modérateur doit lire : les consentements de l'enseignant (Captation, Diffusion) et ceux de trois apprenants
// de la classe, connectés à chaque visio.
//   A (élève 1) : Captation et Diffusion  → « Donner la parole » ; le parcours retire ensuite sa Diffusion (refus 422) ;
//   B (élève 2) : Captation seule          → pas de bouton ;
//   C (élève 3) : Captation et Diffusion  → « Donner la parole », accordée.
// Données fictives, comme #796 : l'enseignant entre par le vrai `join` ; seule la vidéo Jitsi est simulée par le parcours.
// UNE seule séance : la plateforme n'admet qu'un enregistrement actif à la fois (`recordings.max_concurrent`, 1), et un
// enregistrement arrêté reste actif (« processing ») tant que Jibri ne l'a pas livré, ce qui n'arrive jamais en CI.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Enums\ConsentPurpose;
use App\Models\ESBTPAttendance;
use App\Models\Institution;
use App\Models\Seance;
use App\Models\User;
use App\Services\TenantManager;
use App\Services\Visio\Recording\RecordingConsentGuard;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[parler-en-salle] usage : php parler-en-salle.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[parler-en-salle] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
if (! $ecole instanceof Institution || ! $modele instanceof Seance) {
    fwrite(STDERR, "[parler-en-salle] école ou séance modèle introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$compte = function (string $email) use ($ecole): User {
    $u = User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('email', $email)->first();
    if (! $u instanceof User) {
        fwrite(STDERR, "[parler-en-salle] compte introuvable : {$email}\n");
        exit(1);
    }

    return $u;
};

$enseignant = $compte($jeu['comptes']['enseignant'] ?? 'ens1@e2e.test');
$apprenants = ['A' => $compte('eleve1@e2e.test'), 'B' => $compte('eleve2@e2e.test'), 'C' => $compte('eleve3@e2e.test')];

$garde = app(RecordingConsentGuard::class);
$consentir = function (User $u, bool $captation, bool $diffusion) use ($garde): void {
    foreach ([[ConsentPurpose::Capture, $captation], [ConsentPurpose::Diffusion, $diffusion], [ConsentPurpose::Reutilisation, false]] as [$finalite, $accorde]) {
        $garde->record($u, $u, $finalite, $accorde, null, ['origine' => 'e2e-897']);
    }
};
$consentir($enseignant, true, true);
$consentir($apprenants['A'], true, true);
$consentir($apprenants['B'], true, false);
$consentir($apprenants['C'], true, true);

/** Une visio du jeu (même classe, matière, auteur), démarrée il y a 5 min, sa propre salle, les trois apprenants connectés. */
$monter = function (string $titre, int $decalage) use ($modele, $apprenants, $ecole): array {
    $debut = now()->subMinutes(10 - $decalage)->startOfMinute();
    $fin = $debut->copy()->addMinutes(60);
    $seance = $modele->replicate();
    $seance->forceFill([
        'titre' => $titre,
        'date_seance' => $debut,
        'fin_seance' => $fin,
        'visio_enabled' => true,
        'visio_type' => 'jitsi',
        'visio_active' => true,
        'visio_status' => 'active',
        'visio_started_at' => now()->subMinutes(5),
        'visio_ended_at' => null,
        'presences_consignees_at' => null,
        'visio_room_id' => 'lms_e2e_parler_'.bin2hex(random_bytes(8)),
    ])->save();

    foreach ($apprenants as $apprenant) {
        ESBTPAttendance::query()->create([
            'seance_id' => $seance->id,
            'user_id' => $apprenant->id,
            'institution_id' => $ecole->id,
            'joined_at' => now()->subMinutes(4),
            'last_seen_at' => now(),
            'status' => 'connected',
            'is_observer' => false,
        ]);
    }

    return ['id' => $seance->id, 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')];
};

$sortie = [
    'seance' => $monter('Parler en salle E2E', 2),
    'apprenants' => array_map(static fn (User $u): array => ['id' => $u->id, 'nom' => $u->name, 'email' => $u->email], $apprenants),
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));

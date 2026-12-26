<?php

// lms_backend#1926 — monte, dans la base de l'E2E, une visio EN COURS de l'enseignant 1 où le COORDINATEUR participe
// déjà, et SANS Captation : son dernier consentement la refuse. La participation du coordinateur est la plus récente
// (`joined_at` = maintenant) : à l'ouverture de l'application, la reprise du produit (VisioRoom : `visio/active`, puis le
// vrai `join`) l'amène dans CETTE salle, et la fenêtre « Rejoindre le cours » lui laisse cocher ou décocher sa Captation.
// Données fictives, comme #903 ; seule la vidéo Jitsi est simulée par le parcours.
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
    fwrite(STDERR, "[gestion-jeton-choisi] usage : php gestion-jeton-choisi.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[gestion-jeton-choisi] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
if (! $ecole instanceof Institution || ! $modele instanceof Seance) {
    fwrite(STDERR, "[gestion-jeton-choisi] école ou séance modèle introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$compte = function (string $email) use ($ecole): User {
    $u = User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('email', $email)->first();
    if (! $u instanceof User) {
        fwrite(STDERR, "[gestion-jeton-choisi] compte introuvable : {$email}\n");
        exit(1);
    }

    return $u;
};

$coordinateur = $compte($jeu['comptes']['coordinateur'] ?? 'coord@e2e.test');
// Sans Captation au départ : le dernier consentement du coordinateur la refuse (le service de `POST /visio/consent`).
$garde = app(RecordingConsentGuard::class);
foreach ([ConsentPurpose::Capture, ConsentPurpose::Diffusion, ConsentPurpose::Reutilisation] as $finalite) {
    $garde->record($coordinateur, $coordinateur, $finalite, false, null, ['origine' => 'e2e-1926']);
}

// Une visio du jeu (même classe, matière, auteur), démarrée il y a 5 min, sa propre salle.
$debut = now()->subMinutes(8)->startOfMinute();
$fin = $debut->copy()->addMinutes(60);
$seance = $modele->replicate();
$seance->forceFill([
    'titre' => 'Jeton de la gestion E2E',
    'date_seance' => $debut,
    'fin_seance' => $fin,
    'visio_enabled' => true,
    'visio_type' => 'jitsi',
    'visio_active' => true,
    'visio_status' => 'active',
    'visio_started_at' => now()->subMinutes(5),
    'visio_ended_at' => null,
    'presences_consignees_at' => null,
    'visio_room_id' => 'lms_e2e_gestion_'.bin2hex(random_bytes(8)),
])->save();

$participer = function (User $u, bool $observateur, int $depuis) use ($seance, $ecole): void {
    ESBTPAttendance::query()->create([
        'seance_id' => $seance->id,
        'user_id' => $u->id,
        'institution_id' => $ecole->id,
        'joined_at' => now()->subMinutes($depuis),
        'last_seen_at' => now(),
        'status' => 'connected',
        'is_observer' => $observateur,
    ]);
};
// La plus récente de ses participations ouvertes : c'est elle que `visio/active` rend.
$participer($coordinateur, true, 0);

$sortie = [
    'seance' => ['id' => $seance->id, 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')],
    'coordinateur' => $coordinateur->email,
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));

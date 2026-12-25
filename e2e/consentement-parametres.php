<?php

// #899 — prépare, dans la base de l'E2E, ce que le parcours (e2e/parcours-consentement-parametres.mjs) retire ensuite
// par l'écran : le coordinateur et l'admin consentent aux trois finalités, par le MÊME service que la route
// `POST /visio/consent` (VisioConsentService::record, append-only). Monte aussi UNE visio EN COURS (démarrée il y a
// 5 min, sa propre salle), où le coordinateur entre par la fiche pour lire la fenêtre « Rejoindre le cours ».
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\Seance;
use App\Models\User;
use App\Services\TenantManager;
use App\Services\Visio\Recording\VisioConsentService;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[consentement-parametres] usage : php consentement-parametres.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[consentement-parametres] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
if (! $ecole instanceof Institution || ! $modele instanceof Seance) {
    fwrite(STDERR, "[consentement-parametres] école ou séance modèle introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

// Le consentement de la gestion : les trois finalités accordées, puis relues par le service (ce que GET rendra).
$service = app(VisioConsentService::class);
$consentements = [];
foreach (['coordinateur', 'admin'] as $compte) {
    $utilisateur = User::query()->where('email', $jeu['comptes'][$compte] ?? '')->first();
    if (! $utilisateur instanceof User) {
        fwrite(STDERR, "[consentement-parametres] compte {$compte} introuvable dans le jeu\n");
        exit(1);
    }
    $depot = $service->record($utilisateur, ['captation' => true, 'diffusion' => true, 'reutilisation' => true], ['origine' => 'e2e-899']);
    $relu = $service->current($utilisateur)['payload']['data'] ?? null;
    if ($depot['status'] !== 200 || $relu !== ['captation' => true, 'diffusion' => true, 'reutilisation' => true]) {
        fwrite(STDERR, "[consentement-parametres] dépôt du {$compte} non relu : ".json_encode(['depot' => $depot, 'relu' => $relu])."\n");
        exit(1);
    }
    $consentements[$compte] = $relu;
}

// Une plage qui ne ressemble à aucune autre du jeu : début 11 min avant, 59 min.
$debut = now()->subMinutes(11)->startOfMinute();
$fin = $debut->copy()->addMinutes(59);
$seance = $modele->replicate();
$seance->forceFill([
    'titre' => 'Consentement parametres E2E',
    'date_seance' => $debut,
    'fin_seance' => $fin,
    'visio_enabled' => true,
    'visio_type' => 'jitsi',
    'visio_active' => true,
    'visio_status' => 'active',
    'visio_started_at' => now()->subMinutes(5),
    'visio_ended_at' => null,
    'presences_consignees_at' => null,
    'visio_room_id' => 'lms_e2e_consentement_'.bin2hex(random_bytes(8)),
])->save();

$sortie = [
    'seance' => ['id' => $seance->id, 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')],
    'consentements' => $consentements,
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[consentement-parametres] préparé : '.json_encode($sortie)."\n");

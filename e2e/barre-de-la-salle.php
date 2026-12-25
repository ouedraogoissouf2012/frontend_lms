<?php

// #900 — monte, dans la base de l'E2E, UNE visio EN COURS de l'enseignant 1 (démarrée il y a 5 min, sa propre salle),
// pour que le parcours (e2e/parcours-barre-de-la-salle.mjs) y entre par la carte de « Mes séances ». Aucun apprenant,
// aucun consentement : seule la barre de la salle est mesurée.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\Seance;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[barre-de-la-salle] usage : php barre-de-la-salle.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[barre-de-la-salle] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
if (! $ecole instanceof Institution || ! $modele instanceof Seance) {
    fwrite(STDERR, "[barre-de-la-salle] école ou séance modèle introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

// Une plage qui ne ressemble à aucune autre du jeu : début 9 min avant, 53 min.
$debut = now()->subMinutes(9)->startOfMinute();
$fin = $debut->copy()->addMinutes(53);
$seance = $modele->replicate();
$seance->forceFill([
    'titre' => 'Barre de la salle E2E',
    'date_seance' => $debut,
    'fin_seance' => $fin,
    'visio_enabled' => true,
    'visio_type' => 'jitsi',
    'visio_active' => true,
    'visio_status' => 'active',
    'visio_started_at' => now()->subMinutes(5),
    'visio_ended_at' => null,
    'presences_consignees_at' => null,
    'visio_room_id' => 'lms_e2e_barre_'.bin2hex(random_bytes(8)),
])->save();

$sortie = ['id' => $seance->id, 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[barre-de-la-salle] séance montée : '.json_encode($sortie)."\n");

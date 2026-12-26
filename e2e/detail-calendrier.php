<?php

// #877 — monte, dans la base de l'E2E, UNE séance (copie de la séance modèle du jeu : sa classe, sa matière, son
// enseignant) dans 2 h, sans visio, de 43 min (une durée qu'aucun autre jeu n'a). Le parcours
// (e2e/parcours-detail-calendrier.mjs) l'ouvre depuis le calendrier du tableau de bord de l'admin et depuis le calendrier
// des séances du coordinateur, et lit ce que dit chaque fenêtre de détail. Rien d'autre n'est créé.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\Seance;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[detail-calendrier] usage : php detail-calendrier.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[detail-calendrier] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
if (! $ecole instanceof Institution || ! $modele instanceof Seance) {
    fwrite(STDERR, "[detail-calendrier] école ou séance modèle introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$debut = now()->addHours(2)->startOfHour();
$fin = $debut->copy()->addMinutes(43);
$seance = $modele->replicate();
$seance->forceFill([
    'titre' => 'Detail calendrier E2E',
    'date_seance' => $debut,
    'fin_seance' => $fin,
    'visio_enabled' => false,
    'visio_active' => false,
    'visio_status' => null,
    'visio_started_at' => null,
    'visio_ended_at' => null,
    'presences_consignees_at' => null,
])->save();

$sortie = ['id' => $seance->id, 'date' => $debut->format('Y-m-d'), 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[detail-calendrier] séance montée : '.json_encode($sortie)."\n");

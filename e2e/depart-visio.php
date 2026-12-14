<?php

// #796 (remarque n° 12) — monte, dans la base de l'E2E, deux séances de l'enseignant 1 dont la visio est EN COURS
// (démarrée il y a 5 min), pour jouer « Quitter le cours » dans la salle : l'une pour le grand écran (« Terminer la
// séance pour tous »), l'autre pour le téléphone (« Quitter seulement »). Données fictives, comme #814 : l'enseignant
// entre dans la salle par le vrai `join` ; seule la vidéo Jitsi est simulée par le parcours (aucun serveur en CI).
//
// Les deux plages horaires diffèrent d'une minute : la carte ne montre ni titre ni salle d'une séance locale, la plage
// « HH:MM - HH:MM » (UTC, comme l'E2E) la désigne, avant comme après le front mesuré.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\Seance;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[depart-visio] usage : php depart-visio.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[depart-visio] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
if (! $ecole instanceof Institution || ! $modele instanceof Seance) {
    fwrite(STDERR, "[depart-visio] école ou séance modèle introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

/** Une séance du jeu (même classe, matière, auteur), visio démarrée il y a 5 min, sa propre salle. */
$monter = function (string $titre, int $decalage) use ($modele): array {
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
        'visio_room_id' => 'lms_e2e_depart_'.bin2hex(random_bytes(8)),
    ])->save();

    return ['id' => $seance->id, 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')];
};

$sortie = [
    'grand' => $monter('Depart visio E2E, terminer', 0),
    'telephone' => $monter('Depart visio E2E, quitter', 1),
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));

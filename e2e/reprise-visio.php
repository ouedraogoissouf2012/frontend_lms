<?php

// #814 (écran de lms_backend#1888) — monte, dans la base de l'E2E, deux séances de l'enseignant 1 dont la visio vient
// de se TERMINER (il y a 5 min : la fenêtre de démarrage, fin + 30 min, est encore ouverte), pour capturer la carte
// de « Mes séances » :
// - « reprise » : présences NON arrêtées → « Reprendre la visio » ;
// - « arrêtée » : présences arrêtées (`presences_consignees_at`, posé comme la finalisation le pose, #1885 lot 2) →
//   la mention à la place du bouton ; c'est aussi elle qui, rouverte, reçoit le 409 `visio_consignee` du serveur.
//
// Les deux plages horaires diffèrent d'une minute : la carte ne montre ni titre ni salle d'une séance locale, la plage
// « HH:MM - HH:MM » (UTC, comme l'E2E) la désigne, avant comme après le front mesuré.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\Seance;
use App\Models\User;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[reprise-visio] usage : php reprise-visio.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[reprise-visio] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
$enseignant = User::query()->where('email', $jeu['comptes']['enseignant'] ?? '')->first();
if (! $ecole instanceof Institution || ! $modele instanceof Seance || ! $enseignant instanceof User) {
    fwrite(STDERR, "[reprise-visio] école, séance modèle ou enseignant introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

/** Une séance du jeu (même classe, matière, auteur), visio de 60 min terminée il y a `$finIlYa` minutes. */
$monter = function (string $titre, int $finIlYa, bool $arretee) use ($modele): array {
    $fin = now()->subMinutes($finIlYa)->startOfMinute();
    $debut = $fin->copy()->subMinutes(60);
    $seance = $modele->replicate();
    $seance->forceFill([
        'titre' => $titre,
        'date_seance' => $debut,
        'fin_seance' => $fin,
        'visio_enabled' => true,
        'visio_active' => false,
        'visio_status' => 'terminee',
        'visio_started_at' => $debut,
        'visio_ended_at' => $fin,
        'presences_consignees_at' => $arretee ? now() : null,
    ])->save();

    return ['id' => $seance->id, 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')];
};

$sortie = [
    'reprise' => $monter('Reprise visio E2E', 5, false),
    'arretee' => $monter('Presences arretees E2E', 4, true),
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, "[reprise-visio] séances {$sortie['reprise']['id']} (reprise) et {$sortie['arretee']['id']} (arrêtée) montées\n");

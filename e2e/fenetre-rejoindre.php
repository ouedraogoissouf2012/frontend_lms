<?php

// #859 (découverte du test 2) — monte, dans la base de l'E2E, une séance de l'enseignant 1 par taille d'écran, dont la
// visio est PROGRAMMÉE et démarrable (début dans quelques minutes : la fenêtre s'ouvre 15 min avant). L'enseignant la
// démarre pour de vrai (« Démarrer maintenant » : start puis join du produit) et lit la fenêtre « Rejoindre le cours » ;
// l'apprenant 1, de la même classe, la rejoint ensuite par sa fiche de séance et lit la sienne.
//
// Durée de 41 min : la plage « HH:MM - HH:MM » désigne la carte sans collision avec les séances de #857 (47 min).
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\Seance;
use App\Models\User;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[fenetre-rejoindre] usage : php fenetre-rejoindre.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[fenetre-rejoindre] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
$modele = Seance::query()->withoutGlobalScopes()->find($jeu['seance'] ?? 0);
$enseignant = User::query()->where('email', $jeu['comptes']['enseignant'] ?? '')->first();
if (! $ecole instanceof Institution || ! $modele instanceof Seance || ! $enseignant instanceof User) {
    fwrite(STDERR, "[fenetre-rejoindre] école, séance modèle ou enseignant introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

/** Une séance du jeu (même classe, matière, auteur), visio programmée, début dans `$dans` minutes, 41 min. */
$monter = function (string $titre, int $dans) use ($modele): array {
    $debut = now()->addMinutes($dans)->startOfMinute();
    $fin = $debut->copy()->addMinutes(41);
    $seance = $modele->replicate();
    $seance->forceFill([
        'titre' => $titre,
        'date_seance' => $debut,
        'fin_seance' => $fin,
        'visio_enabled' => true,
        'visio_active' => false,
        'visio_status' => 'programmee',
        'visio_started_at' => null,
        'visio_ended_at' => null,
        'presences_consignees_at' => null,
    ])->save();
    $seance->forceFill(['visio_room_id' => 'lms_e2e_fenetre_rejoindre_'.$seance->id])->save();

    return ['id' => $seance->id, 'plage' => $debut->format('H:i').' - '.$fin->format('H:i')];
};

$sortie = [
    'grand' => $monter('Fenetre rejoindre grand E2E', 5),
    'telephone' => $monter('Fenetre rejoindre telephone E2E', 7),
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, '[fenetre-rejoindre] séances montées : '.json_encode($sortie)."\n");

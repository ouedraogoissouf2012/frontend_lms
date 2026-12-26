<?php

// #873 — monte, dans la base de l'E2E, UN enseignant FICTIF de l'école LMS au nom et à l'adresse LONGS (un nom composé,
// une adresse d'établissement), ceux qui faisaient sortir la colonne « Actions » du tableau Utilisateurs à 1 280 px.
// Le parcours (e2e/parcours-actions-utilisateurs.mjs) lit sa ligne. Rien d'autre n'est créé ; le mot de passe est
// aléatoire et n'est écrit nulle part.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\User;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Str;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[actions-utilisateurs] usage : php actions-utilisateurs.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[actions-utilisateurs] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
if (! $ecole instanceof Institution) {
    fwrite(STDERR, "[actions-utilisateurs] école LMS introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

// Commence par « A » : trié par nom, il est sur la 1re page de la liste.
$nom = 'Aya-Christelle Kouadio-N’Guessan épouse Yao-Bamba';
$courriel = 'aya-christelle.kouadio-nguessan.epouse-yao@college-moderne-exemple.test';
$compte = User::query()->firstOrCreate(
    ['email' => $courriel, 'institution_id' => $ecole->id],
    ['name' => $nom, 'role' => 'enseignant', 'password' => Str::random(40)],
);

$sortie = ['id' => $compte->id, 'nom' => $compte->name, 'courriel' => $compte->email];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
fwrite(STDOUT, '[actions-utilisateurs] enseignant fictif monté : '.json_encode($sortie, JSON_UNESCAPED_UNICODE)."\n");

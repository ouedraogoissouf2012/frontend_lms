<?php

// front#914, lms_backend#1936 — prépare, dans la base de l'E2E, ce que le parcours (e2e/parcours-rappels-preference.mjs)
// joue ensuite par l'écran : le lien « Ne plus recevoir les rappels de séance » de l'apprenant de l'école LMS, tel que
// le courriel le portera (LienDeDesabonnement::pourLaPage, la page du front, signée et datée). Vérifie aussi que ses
// rappels sont ACTIFS au départ (aucune ligne : actifs), lus par le seul lecteur du produit (PreferencesDeRappel).
//
// Rien n'est écrit ici : le lien n'est qu'une adresse, c'est le parcours qui coupe et réactive, par l'écran.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\Institution;
use App\Models\User;
use App\Services\Notification\Preferences\LienDeDesabonnement;
use App\Services\Notification\Preferences\PreferencesDeRappel;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[rappels-preference] usage : php rappels-preference.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[rappels-preference] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
if (! $ecole instanceof Institution) {
    fwrite(STDERR, "[rappels-preference] école introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$apprenant = User::query()->where('email', $jeu['comptes']['etudiant'] ?? '')->first();
if (! $apprenant instanceof User) {
    fwrite(STDERR, "[rappels-preference] apprenant introuvable dans le jeu\n");
    exit(1);
}

// Le départ : actifs. Sinon le parcours ne prouverait pas que c'est LUI qui les coupe.
if (app(PreferencesDeRappel::class)->actifs($apprenant) !== true) {
    fwrite(STDERR, "[rappels-preference] les rappels de l'apprenant ne sont pas actifs au départ\n");
    exit(1);
}

$lien = app(LienDeDesabonnement::class)->pourLaPage($apprenant);
$attendu = 'http://127.0.0.1:4173/rappels/desabonnement/'.$apprenant->id.'?';
if (! str_starts_with($lien, $attendu) || ! str_contains($lien, 'expires=') || ! str_contains($lien, 'signature=')) {
    fwrite(STDERR, "[rappels-preference] lien de la page inattendu (ni la page du front, ni signé)\n");
    exit(1);
}

// Le lien signé n'est écrit QUE dans ce fichier, que le parcours lit ; il n'est ni affiché, ni versé aux artefacts.
// Il ne vaut que pour ce serveur éphémère (clé tirée à chaque run).
file_put_contents($fichierSortie, json_encode([
    'etudiant' => ['id' => $apprenant->id, 'depart' => true],
    'lien' => $lien,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
fwrite(STDOUT, '[rappels-preference] préparé : apprenant '.$apprenant->id.", rappels actifs, lien de la page signé\n");

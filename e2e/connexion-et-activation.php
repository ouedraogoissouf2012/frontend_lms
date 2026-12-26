<?php

// #864 (recette du 22/12, C02, T55) — monte, dans la base de l'E2E, deux comptes EN ATTENTE d'activation de l'école
// LMS du jeu, chacun avec un lien d'activation émis par le service du serveur (ActivationTokenService) : l'un VALIDE
// (T55 : « Afficher » sur les deux mots de passe), l'autre ÉCHU (C02 : une invitation expirée offre un nouveau lien).
// Le parcours (e2e/parcours-connexion-et-activation.mjs) n'active aucun compte : le jeton valide sert aux deux tailles.
// Rejoué sur la même base, le jeu reprend les comptes (par adresse) et émet de nouveaux jetons.
//
// Usage : php <ce fichier> <dossier du back> <jeu.json> <fichier de sortie json>

use App\Models\ActivationToken;
use App\Models\Institution;
use App\Models\User;
use App\Services\Activation\ActivationTokenService;
use App\Services\Activation\UsageDuJeton;
use App\Services\TenantManager;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichierJeu, $fichierSortie] = array_pad($argv, 4, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php') || ! is_string($fichierJeu) || ! is_file($fichierJeu) || ! is_string($fichierSortie)) {
    fwrite(STDERR, "[connexion-et-activation] usage : php connexion-et-activation.php <back> <jeu.json> <sortie.json>\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[connexion-et-activation] REFUS : APP_ENV=production\n");
    exit(1);
}

$jeu = json_decode((string) file_get_contents($fichierJeu), true);
$ecole = Institution::query()->where('slug', $jeu['slug'] ?? '')->first();
if (! $ecole instanceof Institution) {
    fwrite(STDERR, "[connexion-et-activation] école introuvable dans le jeu\n");
    exit(1);
}
app(TenantManager::class)->set($ecole);

$enAttente = static function (string $email, string $nom) use ($ecole): User {
    $compte = User::query()->withoutGlobalScopes()->where('institution_id', $ecole->id)->where('email', $email)->first()
        ?? User::factory()->create([
            'institution_id' => $ecole->id, 'role' => 'etudiant', 'email' => $email, 'name' => $nom,
            'klassci_token' => null, 'klassci_id' => null, 'klassci_enseignant_id' => null,
        ]);
    $compte->forceFill(['activation_en_attente' => true])->save();

    return $compte;
};
$jetons = app(ActivationTokenService::class);

$valide = $jetons->emettre($enAttente('invite.valide.e2e864@exemple.invalid', 'Invité valide E2E 864'), UsageDuJeton::Activation);
$echu = $jetons->emettre($enAttente('invite.echu.e2e864@exemple.invalid', 'Invité échu E2E 864'), UsageDuJeton::Activation);
ActivationToken::query()->whereKey($echu->id)->update(['expires_at' => now()->subDay()]);

$sortie = [
    'slug' => $ecole->slug,
    'valide' => $valide->clair,
    'echu' => $echu->clair,
    'emailEchu' => 'invite.echu.e2e864@exemple.invalid',
];
file_put_contents($fichierSortie, json_encode($sortie, JSON_PRETTY_PRINT));
fwrite(STDOUT, "[connexion-et-activation] préparé : deux comptes en attente, un jeton valide et un échu\n");

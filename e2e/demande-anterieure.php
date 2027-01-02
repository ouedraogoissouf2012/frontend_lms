<?php

// lms_backend#1976 (E01, étape 3) : pose en base de l'E2E la demande B de e2e/demandes.mjs, SANS type. Le serveur
// exige désormais le type d'établissement : une demande sans type ne passe plus par l'API. Elle reste pourtant un état
// réel, celui des demandes ANTÉRIEURES (déposées avant le 01/01/2027, en mode tolérant), que l'écran du supradmin dit
// « Non renseigné » (#865 E01). Les champs viennent de demandes.mjs, exportés en JSON par le pas E2E : une seule source.
//
// Usage : php <ce fichier> <dossier du back> <fichier JSON de la demande>

use App\Models\SchoolRegistrationRequest;
use Illuminate\Contracts\Console\Kernel;

[$script, $back, $fichier] = array_pad($argv, 3, null);
if (! is_string($back) || ! is_file($back.'/vendor/autoload.php')) {
    fwrite(STDERR, "[demande-anterieure] dossier du back introuvable\n");
    exit(1);
}
$champs = is_string($fichier) && is_file($fichier) ? json_decode((string) file_get_contents($fichier), true) : null;
if (! is_array($champs) || ! is_string($champs['email_demandeur'] ?? null)) {
    fwrite(STDERR, "[demande-anterieure] demande illisible : {$fichier}\n");
    exit(1);
}
if (array_key_exists('type_etablissement', $champs)) {
    fwrite(STDERR, "[demande-anterieure] REFUS : une demande antérieure ne porte pas de type\n");
    exit(1);
}

require $back.'/vendor/autoload.php';
$app = require $back.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (app()->environment('production')) {
    fwrite(STDERR, "[demande-anterieure] REFUS : APP_ENV=production\n");
    exit(1);
}

$demande = SchoolRegistrationRequest::query()->firstOrCreate(['email_demandeur' => $champs['email_demandeur']], $champs);
echo "[demande-anterieure] « {$demande->nom_ecole} » posée sans type (id {$demande->id})\n";

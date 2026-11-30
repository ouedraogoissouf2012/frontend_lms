# Captures de l'écran A du carnet de notes (frontend_lms#761 → #692)

**Données d'exemple.** Aucune donnée de production, aucun appel réseau, rien d'écrit en base.

- Version capturée : `dev` à `b38ba233`. Depuis la fusion de #761 (`c66f3939`), seul `ClasseEtudiantsTab` a changé, et il
  n'est pas à l'écran.
- Le VRAI composant `ClasseResultatsTab`, monté seul ; l'adaptateur axios rend une réponse figée du contrat
  `GET /lms/classes/{id}/resultats` (lms_backend#1698, `cellules`).
- Les chiffres (moyennes de matière, générale pondérée, rang, notes manquantes, statistiques) sont CALCULÉS depuis les
  cases, par les règles du serveur (`Classement.php` : statistiques sur les seuls élèves classés).
- Bureau : 1280 px ; téléphone : 390 px émulés (×2). Clair et sombre.

| Fichier | Vue |
|---|---|
| `gestion-bureau-clair.png`, `gestion-bureau-sombre.png` | gestion, bureau |
| `gestion-telephone-clair.png` | gestion, téléphone |
| `gestion-telephone-sombre-carnet-defile.png` | gestion, téléphone, carnet défilé de 260 px |
| `eleve-telephone-clair.png`, `eleve-bureau-sombre.png` | « Mes résultats » de l'élève |

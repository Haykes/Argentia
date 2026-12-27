# Argentia · Silver Palace

[**Ouvrir Argentia**](https://haykes.github.io/Argentia/) · [Guide de démarrage](#découvrir-laccueil) · [Installation Docker](#essayer-avec-docker) · [Vérifications](#vérifications)

Argentia est un carnet de captures en français pour les joueurs de Silver Palace. Importe tes images en une seule fois ou laisse-toi guider par trois fiches. Tu peux consulter ton bilan sans inscription, sans classement et sans rien saisir.

[![Ouvrir le carnet de captures de Silver Palace](public/assets/argentia.webp)](https://haykes.github.io/Argentia/)

## Commencer en ligne

1. Ouvre [Argentia](https://haykes.github.io/Argentia/) et choisis **Importer mes captures** pour ajouter tout ton lot ou **Guide en 3 captures** pour commencer.
2. Consulte **Mon bilan** pour parcourir tes images. La saisie de valeurs reste facultative.
3. Dans **Sauvegardes**, utilise **Télécharger ma copie** avant de changer de navigateur, d’appareil ou de site.

**Tu utilisais le carnet sur ton PC ?** Le site public et l’adresse locale ont deux espaces de stockage distincts. Pour transférer ton carnet, télécharge une copie depuis l’ancienne adresse puis ouvre **Sauvegardes → Restaurer une copie** sur la nouvelle. La restauration remplace les données déjà présentes sur la nouvelle adresse.

## Essayer avec Docker

Il faut Docker avec le module Compose et les conteneurs Linux. Depuis le dossier qui contient `compose.yaml`, lance la commande suivante.

```sh
docker compose up -d --build --wait app
```

Ouvre [le carnet local](http://127.0.0.1:8088/). L’écoute est limitée à la machine locale. Le premier démarrage télécharge les images et les paquets Composer. Aucun serveur de base de données, PHP ou Node n’est nécessaire sur l’hôte pour utiliser le carnet.

Pour arrêter le service, lance `docker compose down`. Pour le relancer après une modification du code, réutilise la commande de démarrage. La variable d’environnement `ARGENTIA_PORT` permet de changer de port. Un port, une adresse ou un navigateur différent ouvre un autre espace de stockage. Exporte ta copie avant de changer.

## Découvrir l’accueil

La page **Accueil** te donne accès aux six rubriques. Clique sur une illustration pour ouvrir les fiches correspondantes, ou sur **Voir les 34 fiches** pour parcourir le catalogue. Le bouton **Guide en 3 captures** ouvre le parcours court. Les trois étapes de **Tes premiers pas** ouvrent directement les mêmes fiches. Tu peux reprendre une étape, compléter une note ou lancer l’impression du guide depuis l’accueil.

Les étoiles à droite de la barre de navigation activent ou coupent les animations. Ce choix est mémorisé dans le navigateur. Lorsque la réduction des mouvements est activée sur ton appareil, elle prend la priorité. Les animations sont décoratives et toutes les commandes restent disponibles sans elles.

## Faire son relevé

- **Tu as déjà des captures ?** Sur l’**Accueil** ou dans **Carnet**, clique sur **Importer mes captures** et sélectionne tout le lot. Tu peux aussi déposer des fichiers sur la page ou coller une image. Le carnet vérifie les fichiers un à un et indique les doublons et les erreurs. Ouvre **Mon bilan** pour parcourir les captures avec les flèches.
- **Tu pars de zéro ?** Le parcours **L’essentiel** propose trois écrans, réputation et crise, équipe active et agenda du jour. Ouvre une fiche pour savoir quoi cadrer. Une seule image suffit pour commencer. Le serveur et la version du jeu sont facultatifs.
- **Tu veux trier ?** Utilise **Classer ou retirer**, sélectionne plusieurs images et choisis une fiche. **Classer** déplace le lot et valide la fiche. La progression mesure les fiches validées, indépendamment du nombre de captures.
- **Tu veux approfondir ?** Ouvre **Toutes les fiches** pour consulter les 34 fiches réparties en six catégories. **Imprimer la liste** produit le guide court ou la liste complète selon le parcours. Les raccourcis correspondent aux touches PC par défaut. Les écrans accessibles dépendent de la version et de la progression.

Les images restent des références visuelles. Argentia ne lit ni le processus du jeu ni les valeurs sur les captures. Les champs et les notes sont facultatifs. **Mon bilan** rassemble aussi les réponses et les brouillons. Le texte copié et le PDF du bilan excluent les captures. Masque les identifiants, les conversations et les données de paiement avant de partager un fichier.

| Catégorie | Fiches | Contenu |
| --- | ---: | --- |
| Compte | 4 | Serveur, réputation, niveau de crise, vitalité, courrier |
| Activités | 10 | Agenda, événements, Plan, récompenses, défis et boss |
| Partenaires | 8 | Équipes, niveaux, Méthodes, Psyché, Mobiles, Outils, Épiphanies et réacteurs |
| Inventaire | 4 | Monnaies, ressources, boîtes et équipement en réserve |
| Monde | 4 | Quêtes, quartiers, affaires, propriétés, collections et hauts faits |
| Révélations | 4 | Bannières, historiques et boutique |

## Garder ses données

Les données sont enregistrées dans IndexedDB sur l’appareil. Aucun compte distant, outil de suivi ou service d’analyse d’images n’est intégré. Deux personnes utilisant le même profil de navigateur et la même adresse partagent le même carnet. Utilise des profils séparés sur un ordinateur partagé. La navigation privée ou l’effacement des données du site peuvent faire perdre le carnet. Si le navigateur refuse le stockage, un message signale le mode temporaire.

- **Sauvegarde**. Les images sont incluses par défaut. Le format est choisi automatiquement selon leur poids total. Au-delà de 32 Mio d’images, le carnet produit un fichier `.argentia` de 2 Gio maximum. Pour les petits lots ou une copie sans images, il produit un fichier JSON. Les anciennes sauvegardes JSON jusqu’à 256 Mio restent acceptées. Garde ces fichiers non chiffrés en lieu sûr.
- **Captures**. PNG, JPEG ou WebP, 12 Mio et 32 mégapixels maximum par fichier, 16 384 pixels maximum par côté. Le carnet peut conserver 256 captures non classées et 64 par fiche, selon l’espace disponible. Pour les grandes images, il privilégie une copie WebP de 2 560 × 1 600 pixels maximum si elle est plus légère. Conserve tes originaux pour garder tous les détails.
- **Restauration**. L’import valide la copie avant confirmation. Il remplace l’intégralité du carnet local. Restaurer une copie sans images supprime donc les images de l’ancien carnet. Exporte le carnet actuel avant le remplacement.
- **Ancien Argentia v1**. L’import d’un fichier de progression historique reprend uniquement les fiches de relevé, leurs champs, leur statut, leur date et leurs notes. La composition des équipes, les recommandations personnalisées, les calculs et les fichiers image liés restent dans l’ancienne application. Conserve une copie de l’original.

## Développement

Le service de production exécute Symfony 7.4 LTS, Twig et PHP 8.4 sous Apache avec un utilisateur non privilégié. Le contrôleur ne propose qu’une route de lecture. Le rendu HTML et les données de départ sont identiques pour chaque joueur. Le code JavaScript gère localement l’édition, les filtres, les images et les sauvegardes. Les ressources web sont servies par le site.

- `data/screens.fr.json` contient les consignes, les chemins et les libellés de champs. Conserve les identifiants et l’ordre des champs pour relire les sauvegardes existantes.
- `src/Catalog/ScreenCatalog.php` contrôle la structure et les identifiants du catalogue. Les modèles se trouvent sous `templates/`.
- `public/assets/` ne doit contenir que les ressources publiques. Les modules n’utilisent aucun outil de compilation.
- `bin/with-secret` initialise un secret éphémère au démarrage si `APP_SECRET` est absent. Le carnet n’ouvre aucune session PHP.
- `bin/export.php` génère la page statique depuis le noyau Symfony et copie les ressources. La cible Docker `pages` ne contient ni PHP ni les fichiers du projet.

### Vérifications

```sh
docker compose --profile tools run --build --rm check
```

Cette commande lance PHPUnit, PHPStan au niveau maximal et les vérifications du conteneur et des vues Twig. L’essai qui refuse une requête POST produit volontairement une ligne HTTP 405 dans les journaux de test.

Les tests JavaScript nécessitent Node.js 24 et npm. Pour les tests du navigateur, laisse le service local actif.

```sh
npm ci --ignore-scripts
npm run format:check
npm test
npx playwright install chromium
npm run test:e2e
```

Définis `BROWSER_CHANNEL=msedge` pour utiliser Edge installé au lieu de télécharger Chromium. La variable `ARGENTIA_URL` accepte une autre URL de test avec une barre oblique finale. Playwright utilise des contextes isolés et des exemples fictifs. Il vérifie notamment les pièces jointes, la navigation au clavier, l’affichage étroit, les conflits entre onglets et la restauration. Les contrôles automatisés axe ne couvrent pas toute l’accessibilité.

## Déployer sur GitHub Pages

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) sert des fichiers statiques. Symfony peut produire ces fichiers en local ou lors de la construction. Génère le site dans un dossier de sortie vide.

```sh
docker build --target pages --output type=local,dest=dist .
```

Utilise un serveur HTTP pour consulter le résultat. Les modules ne doivent pas être ouverts par double-clic en mode fichier. N’inclus aucun carnet sauvegardé, relevé, fichier de connexion ou capture personnelle dans le dépôt. Privilégie une origine dédiée, car les applications de même origine peuvent accéder au même stockage navigateur.

Le site en ligne est servi depuis la racine de la branche [`gh-pages`](https://github.com/Haykes/Argentia/tree/gh-pages). Après les vérifications, publie uniquement le contenu du dossier `dist` sur cette branche, en conservant le fichier `.nojekyll`. Les sources Symfony et les tests restent sur `main`.

Le workflow [Vérifications](https://github.com/Haykes/Argentia/actions/workflows/checks.yml) teste le service Docker et le site statique. Le déploiement reste indépendant. Pour passer à un déploiement manuel par GitHub Actions, installe le modèle [`automation/pages.yml`](automation/pages.yml) dans `.github/workflows/`, choisis **Settings → Pages → GitHub Actions**, puis lance **Publier le carnet sur Pages**.

## Crédits

Outil de fans indépendant. Silver Palace et les noms du jeu appartiennent à leurs titulaires respectifs. L’illustration d’accueil et les six objets dessinés en SVG ont été créés pour Argentia. Les licences des [icônes Lucide](public/assets/licenses/lucide.txt), d’[Inter](public/assets/licenses/inter.txt) et de [Source Serif 4](public/assets/licenses/source-serif-4.txt) accompagnent les fichiers. Le dépôt ne concède pas de licence générale de redistribution du code à ce stade.

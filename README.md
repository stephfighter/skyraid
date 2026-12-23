# Skyraid — Opération Azur

Pilote un chasseur à travers huit secteurs, des îles de l’archipel d’Azur aux confins de l’orbite terrestre. Chaque mission commence par une traversée sous le feu des escadrilles ennemies et se termine par un duel contre un boss à deux phases.

![Combat contre le Léviathan dans l’archipel](docs/archipel.png)
![Vol nocturne dans Néo-Lumière](docs/cite.png)

## Jouer

Ouvre `index.html` dans un navigateur récent en gardant les dossiers `src` et `assets` à côté. Le jeu fonctionne hors connexion, sans installation ni compte. Sur téléphone, privilégie le mode paysage.

Dans **Hangar**, choisis l’Albatros pour son tir précis, le Faucon pour sa vitesse et son tir en éventail ou le Bison pour sa résistance et son double canon. Les trois sont disponibles dès le départ. Sélectionne **Jouer** puis **01 · Archipel d’Azur** pour décoller.

| Action | Clavier | Souris ou écran tactile |
| --- | --- | --- |
| Naviguer | Flèches, Entrée, Échap | Cliquer ou toucher |
| Piloter | Flèches, ZQSD ou WASD | Glisser dans la zone de jeu |
| Tir continu | Maintenir Espace | Garder le contact |
| Bombe | X ou Maj | Clic droit ou bouton bombe |
| Pause et reprise | P ou Échap | Bouton pause puis Reprendre |

Les bombes effacent les tirs ennemis, endommagent les adversaires et protègent brièvement ton avion. En vol, la croix rouge répare deux points de vie, les chevrons bleus renforcent les tirs pendant neuf secondes et les étoiles rapportent 100 crédits.

## Campagne

Tu commences avec 1 000 crédits. Chaque première victoire débloque la mission suivante et ajoute 500 crédits aux gains du vol. Les crédits obtenus lors d’une défaite restent acquis. Quitter ou recommencer depuis la pause abandonne les gains de la tentative en cours.

Dans la boutique, un clic sur un équipement achète le niveau affiché. Chacun a trois niveaux permanents communs à toute la flotte. Le canon tire plus fort et plus vite, le blindage augmente la résistance, les missiles traquent leurs cibles et les bombes augmentent la réserve de chaque vol.

Le navigateur conserve la progression, les crédits, l’avion, le record et le réglage sonore dans son stockage local. Les sauvegardes sont propres au navigateur et à l’adresse de jeu. Le comportement du stockage local pour un fichier ouvert directement dépend du navigateur. Les sessions privées et les navigateurs qui bloquent le stockage peuvent oublier la progression.

## Développement

Le jeu utilise JavaScript, Canvas 2D et Web Audio. Il n’y a aucune dépendance d’exécution. Le terrain est dessiné en 480 × 270 et la simulation progresse par pas fixes de 1/60 s. Les commandes et les menus sont en HTML.

| Fichier | Rôle |
| --- | --- |
| `src/game.js` | Menus, campagne, sauvegarde, boutique et entrées |
| `src/combat.js` | Vol, vagues, boss, collisions, effets et rendu du combat |
| `src/scenery.js` | Huit paysages en parallaxe et cache des plans |
| `src/sprites.js` | Dessin et animation des avions, ennemis et boss |
| `src/art.js` | Lettrage du logo et icônes |
| `src/sound.js` | Synthèse des thèmes et des bruitages |

Pour produire un fichier unique, exécute `node build.js`. Le résultat dans `dist/index.html` contient le code, la police, sa licence et l’illustration d’accueil. Il peut être renommé et déplacé seul. Le dépôt peut également être hébergé tel quel sur un serveur de fichiers statiques.

### Vérification

- `node tests/combat.test.js` simule les commandes, les bonus, la défaite et huit victoires contre les boss.
- Le test d’intégration facultatif utilise Playwright et Chromium. Sers le projet sur le port 3000 avec `python3 -m http.server 3000` puis lance `node tests/browser.cjs` dans un autre terminal. Les variables `APP` et `CHROMIUM` permettent de spécifier une autre adresse et un exécutable Chromium local.

## Crédits

Création originale pour le navigateur. Les décors, appareils, boss et effets de combat sont dessinés par le code. L’illustration d’accueil a été générée avec OpenAI. La police Jersey 10 de The Soft Type Project Authors est distribuée sous [SIL Open Font License 1.1](assets/OFL.txt).

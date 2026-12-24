# Skyraid — Opération Azur · 1.2.0

Pilote un chasseur à travers huit secteurs, des îles de l’archipel d’Azur aux confins de l’orbite terrestre. Chaque mission commence par une traversée sous le feu des escadrilles ennemies et se termine par un duel contre un boss à deux phases.

![Combat contre le Léviathan dans l’archipel](docs/archipel.png)
![Vol nocturne dans Néo-Lumière](docs/cite.png)

## Jouer

Ouvre `index.html` dans un navigateur récent en gardant les dossiers `src` et `assets` à côté. Le jeu fonctionne hors connexion, sans installation ni compte. Sur téléphone, privilégie le mode paysage.

Dans **Hangar**, choisis l’Albatros pour son tir précis, le Faucon pour sa vitesse et son tir en éventail ou le Bison pour sa résistance et son double canon. Les trois sont disponibles dès le départ. Sélectionne **Jouer**, règle la difficulté et l’arme en bas de l’écran, puis choisis **01 · Archipel d’Azur** pour décoller.

| Action | Clavier | Souris ou écran tactile | Manette standard |
| --- | --- | --- | --- |
| Naviguer | Flèches, Entrée, Échap | Cliquer ou toucher | Croix ou stick gauche, A, B |
| Piloter | Flèches, ZQSD ou WASD | Glisser dans la zone de jeu | Stick gauche ou croix |
| Tir continu | Maintenir Espace | Garder le contact | A ou RT |
| Arme secondaire | C | Clic central ou bouton éclair | X ou RB |
| Bombe | X ou Maj | Clic droit ou bouton bombe | B |
| Pause et reprise | P ou Échap | Bouton pause puis Reprendre | Start |

Clique sur **Salve guidée** pour ouvrir l’arsenal. Chaque avion peut emporter gratuitement une arme secondaire. Maintiens la commande de tir spécial pour tirer dès la fin de chaque recharge.

| Arme | Effet | Recharge |
| --- | --- | --- |
| Salve guidée | Quatre missiles se répartissent les cibles | 3,4 s |
| Air-sol | Trois roquettes plongent vers le sol | 3 s |
| Fragmentation | Un obus libère onze fragments en éventail | 4,2 s |
| Laser | Un rayon traverse les lignes ennemies | 4,8 s |
| Napalm | Une zone en feu persiste deux secondes | 4 s |

Enchaîne les destructions à moins de quatre secondes d’intervalle. Le multiplicateur de score monte tous les quatre ennemis jusqu’à ×5. Un impact ou une série interrompue le ramène à ×1. Les crédits restent indépendants de ce multiplicateur.

Les bombes effacent les tirs ennemis, endommagent les adversaires et protègent brièvement ton avion. En vol, la croix rouge répare deux points de vie, les chevrons bleus renforcent les tirs pendant neuf secondes et les étoiles rapportent 100 crédits.

## Musique et bruitages

À la première interaction, le jeu démarre le thème du hangar. Chaque mission a ensuite son propre thème. L’alerte de boss lance **Sur la cible** ou, en dernière mission, **Face à Némésis**. Deux jingles ponctuent la victoire et la défaite.

Clique sur les curseurs en haut à droite ou appuie sur **M** dans les menus. À la manette, utilise **Start** depuis le menu. En vol, passe par **Pause → Réglages audio**.

- Les volumes **Musique** et **Bruitages** sont indépendants et mémorisés dans `skyraid.audio.v1`. Le haut-parleur coupe les deux sans modifier les volumes.
- La cassette permet de sélectionner et d’écouter les onze thèmes. En pause, tu peux les parcourir sans relancer la mission. La musique du combat reprend ensuite là où elle s’était arrêtée.
- Les trois appareils ont des attaques de canon différentes. Les tirs soutenus sont atténués après le premier tir, les explosions se positionnent en stéréo, et les alarmes et gros impacts font brièvement baisser la musique. Une double alerte accélérée indique le dernier point de vie.

![Mixeur avec préécoute du thème de l’Archipel d’Azur](docs/mixeur.jpg)

## Campagne

**Facile** ajoute trois points de vie et ralentit les tirs ennemis. **Normal** conserve le rythme et la résistance des ennemis de la V1.0. **Expert** renforce les adversaires et leurs salves. La progression et le record sont communs aux trois difficultés.

Tu commences avec 1 000 crédits. Chaque première victoire débloque la mission suivante et ajoute 500 crédits aux gains du vol. Les crédits obtenus lors d’une défaite restent acquis. Quitter ou recommencer depuis la pause abandonne les gains de la tentative en cours.

Dans la boutique, un clic sur un équipement achète le niveau affiché. Chacun a trois niveaux permanents communs à toute la flotte. Le canon tire plus fort et plus vite, le blindage augmente la résistance, les missiles traquent leurs cibles et les bombes augmentent la réserve de chaque vol.

Le navigateur conserve la progression, les crédits, l’équipement, le record et les réglages dans son stockage local. Sur la même origine, la V1.2 reprend la sauvegarde V1.1, ou à défaut celle de la V1.0, puis écrit dans `skyraid.campaign.v1.2`. Les anciennes versions gardent leurs propres sauvegardes. La persistance en navigation privée ou depuis un fichier ouvert directement dépend du navigateur.

## Comparer deux versions

1. Depuis **Carnet de vol → Banc d’essai**, sélectionne une des huit missions et un appareil. Toutes les missions sont accessibles, y compris celles qui restent à débloquer en campagne.
2. **Vol libre** lance le moteur choisi en conditions de base, sans achat, gain ni déblocage. Le moteur de combat 1.0.0 utilise les menus, les sons et le carnet de la 1.2.0.
3. **Comparer** exécute trois vols automatiques en difficulté normale avec les mêmes commandes de déplacement et de tir principal. Le premier utilise la V1.0, le deuxième la V1.2 sans spécial, le dernier la V1.2 avec l’arme choisie. Le pilote alterne montée et descente, sans bombe. Compare les impacts, la survie et le temps de combat du boss. Les combos changent le barème de score entre versions.
4. Ouvre un rapport pour parcourir la chronologie. **Revoir** rejoue les commandes à vitesse ×1, ×2 ou ×4. Utilise Espace ou le bouton de vitesse pour changer le rythme. La relecture ne crée aucun vol et ne verse aucun crédit.

Pour comparer le son des versions, lance la même relecture 1.1.0 dans la page d’origine et la page 1.2.0 à vitesse normale. Le carnet garde l’étiquette de version du vol enregistré. La version ouverte détermine la bande-son.

![Rapport du Bison contre le Nautilus en mission 6](docs/rapport.jpg)

Pour reproduire cet essai, choisis **06 · Mer d’orage**, **Bison** et **Salve guidée**, puis **Comparer**. Sur ce parcours automatique, le Bison perd contre le Nautilus sans tir spécial. Avec la salve guidée, il termine le combat avec un point de vie. Le résultat dépend de la trajectoire du pilote.

## Partager et analyser les parties

Le carnet local est actif par défaut. Le jeu n’envoie rien à un serveur. Il conserve jusqu’à 100 vols par navigateur et par origine, avec un point de sauvegarde toutes les cinq secondes de jeu, à la pause et en quittant la page. Une partie interrompue conserve son dernier point de sauvegarde. En cas de manque d’espace, les rapports sont prioritaires sur les relectures. Une partie de plus de 20 minutes conserve uniquement son rapport et ses événements.

Dans **Carnet de vol → Données**, exporte régulièrement le **JSON** pour partager les relectures et les événements, ou le **CSV** pour analyser les résultats dans un tableur. Le bouton **JSON** d’un rapport exporte un vol individuel. **Importer JSON** ajoute les vols inconnus dans la limite des places disponibles. Les doublons sont ignorés. Tu peux aussi désactiver l’enregistrement ou effacer le carnet sans modifier la campagne.

Le JSON utilise le schéma `skyraid.flights/1` et une liste `flights`. Chaque vol a un identifiant aléatoire horodaté, une date UTC et une version. Le CSV reprend les champs de synthèse en UTF-8, séparés par des points-virgules.

| Champs | Lecture |
| --- | --- |
| `mode`, `pilot`, `scenario` | Campagne ou essai, pilote humain (`human`), test automatisé du navigateur (`qa`) ou pilote automatique (`auto`). Le scénario distingue `manual`, `baseline` et `armed`. |
| `stage`, `plane`, `weapon`, `difficulty` | Indices commençant à zéro, dans l’ordre des menus ci-dessus. La mission 6 est `stage=5`. Le scénario `baseline` n’utilise aucune arme secondaire. |
| `ticks`, `bossTick`, `phaseTick` | Durée, arrivée du boss et début de sa phase 2 en pas de 1/60 s, pauses exclues. Une étape non atteinte vaut zéro. |
| `earned`, `credits` | Crédits collectés en vol et total effectivement versé à la campagne, prime incluse. |
| `events` | Jusqu’à 1 024 événements sous la forme `[instant, type, détail, PV]`. La V1.0 donne moins de détails sur les dégâts et les bonus. |
| `inputs` | Commandes de jeu regroupées en `[durée en pas, x, y, actions]`. Axes de −127 à 127. Additionner 1 pour le tir, 2 pour la bombe, 4 pour le spécial. La valeur `null` indique une relecture indisponible. |

## Intégration dans un portail

Construire chaque tag avec `node build.js` et publier son `dist/index.html` sous un chemin distinct, par exemple `/skyraid/1.1.0/` et `/skyraid/1.2.0/`. Conserver la même origine HTTPS et le même contexte de stockage pour retrouver les sauvegardes. Une iframe doit autoriser la manette et le plein écran (`allow="gamepad; fullscreen"`). Si une sandbox est utilisée, prévoir les téléchargements pour les exports et une origine de stockage persistante pour le carnet.

La V1.2 accepte `?test=1` pour ouvrir le banc, `?journal=1` pour le carnet et `?qa=1` pour marquer les vols manuels d’un testeur automatisé. Utiliser `?test=1&qa=1` pour tester sans affecter la campagne. L’ancienne page V1.0 reste inchangée. Pour enregistrer des vols avec cet ancien moteur, passer par le banc de la V1.2.

## Développement

Le jeu utilise JavaScript, Canvas 2D et Web Audio. Il n’y a aucune dépendance d’exécution. Le terrain est dessiné en 480 × 270 et la simulation progresse par pas fixes de 1/60 s. Les commandes et les menus sont en HTML.

| Fichier | Rôle |
| --- | --- |
| `src/game.js` | Menus, campagne, sauvegarde, boutique et entrées |
| `src/gamepad.js` | Manette standard, navigation et déconnexion |
| `src/combat.js` | Vol, vagues, boss, collisions, effets et rendu du combat |
| `src/versions/combat-1.0.0.js` | Moteur historique du tag `v1.0.0` exposé sous `ClassicCombat` |
| `src/effects.js` | Dégâts visuels, fumée, débris et explosions |
| `src/flights.js` | Journal, simulateur comparatif, export et relecture |
| `src/journal.js` | Carnet, rapports, gestion des données et banc d’essai |
| `src/scenery.js` | Huit paysages en parallaxe et cache des plans |
| `src/sprites.js` | Dessin et animation des avions, ennemis et boss |
| `src/art.js` | Lettrage du logo et icônes |
| `assets/soundbank.js` | 33 enregistrements MP3 intégrés, utilisables hors connexion |
| `src/sound.js` | Décodage à la demande, boucles, fondus et mixage Web Audio |
| `src/mixer.js`, `mixer.css` | Volumes et lecteur de thèmes |

Pour produire un fichier unique, exécute `node build.js`. Le résultat dans `dist/index.html` contient le code, la banque de sons, la police, sa licence et l’illustration d’accueil. Il peut être renommé et déplacé seul. Le dépôt peut également être hébergé tel quel sur un serveur de fichiers statiques.

### Vérification

- `node tests/combat.test.js` vérifie les huit boss, les armes, les combos et les difficultés.
- `node tests/gamepad.test.js` vérifie une manette simulée. `node tests/flights.test.js` contrôle le stockage, les imports et la relecture.
- Après `node build.js`, `node tests/audio.cjs` utilise Playwright et Chromium pour tester le fichier autonome hors ligne. Il vérifie le décodage des 33 sons, les transitions, le mixeur, la pause, la sauvegarde V1.1 et le mode muet.
- `node scripts/compare.cjs --out ../Skyraid-essais` produit 24 vols, vérifie chaque relecture puis écrit les fichiers `.json` et `.csv`. Les appareils et les armes alternent à chaque mission. Pour imposer le Bison et le laser, ajouter `--plane 2 --weapon 3`.
- Les tests d’intégration facultatifs utilisent Playwright et Chromium. `node tests/journal.cjs` fonctionne sans serveur. Pour la campagne, exécuter `node build.js`, servir `dist` avec `python3 -m http.server 3000 --directory dist` puis lancer `SKYRAID_LOG=../Skyraid-QA.json node tests/browser.cjs` dans un autre terminal. `APP` et `CHROMIUM` permettent de spécifier une autre adresse et un exécutable Chromium local.

## Crédits

Création originale pour le navigateur. Les décors, appareils, boss et effets de combat sont dessinés par le code. L’illustration d’accueil a été générée avec OpenAI. Les musiques instrumentales et les bruitages ont été créés avec Sound, puis découpés, ajustés en niveau et compressés pour le jeu. La police Jersey 10 de The Soft Type Project Authors est distribuée sous [SIL Open Font License 1.1](assets/OFL.txt).

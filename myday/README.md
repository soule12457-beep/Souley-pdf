# MyDay

Application Android personnelle : tâches, agenda, habitudes, minuteur Focus, projets et statistiques.
Elle fonctionne hors connexion, sans compte ; les données restent sur le téléphone (SQLite) et peuvent
être sauvegardées dans un fichier depuis les réglages.

## Commandes

| Commande | Rôle |
|---|---|
| `npm ci` | Installer les dépendances |
| `npm test` | Lancer les tests (logique et base de données) |
| `npm run typecheck` | Vérifier les types TypeScript |
| `npm run lint` | Vérifier la qualité du code |
| `npm run web` | Aperçu dans le navigateur (sans notifications) |
| `npm run android` | Compiler et lancer sur un téléphone branché en USB |

## Fabriquer l'APK

Sur GitHub, le workflow « Build MyDay APK » le fabrique et le propose en téléchargement.
Sur un ordinateur équipé du SDK Android et de Java 17 ou plus :

```sh
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
```

L'APK se trouve dans `android/app/build/outputs/apk/release/`. Il est signé avec la clé de test
standard de React Native : c'est suffisant pour un usage personnel, pas pour le Play Store.

Avant chaque nouvelle version, augmenter `version` et `android.versionCode` dans `app.json`.

## Organisation

```
src/
├── app/         écrans et navigation (Expo Router)
├── components/  composants réutilisables
├── features/    un dossier par module : accès aux données, logique, affichage
├── database/    migrations SQLite et réglages
├── services/    notifications (le plan des rappels est recalculé depuis la base), sons, sauvegardes
├── hooks/       lecture et écriture des données, date du jour
├── theme/       couleurs, polices, espacements, durées d'animation
└── utils/       dates, répétitions
modules/         code Android propre à MyDay (minuteur, raccourcis de l'icône)
```

Pour modifier la structure de la base, ajouter une migration à la fin de `src/database/migrations.ts`
sans toucher aux précédentes : les données déjà enregistrées sont ainsi conservées.

## Événements

`eventTone` dans `src/theme/index.ts` donne les couleurs d'un événement : l'accent de l'application, ou celle choisie par
l'utilisateur (colonne `tone`, vide pour l'accent). L'ancienne colonne `color` n'est plus affichée depuis la 2.5 ; elle est
conservée pour ne rien perdre des anciennes données.

`src/utils/recurrence.ts` contient les rythmes de répétition (`days:1010000` = lundi et mercredi). Une série est une
seule ligne ; un jour retiré ou déplacé est noté dans `event_exceptions`.
`src/features/tasks/quickParse.ts` lit les phrases en français ; `audit.test.ts` liste celles qui doivent être comprises.
`src/features/agenda/EventDrag.tsx` gère le déplacement par appui long dans les vues Jour et Semaine.

## Organisation de la journée

`src/features/organize/engine.ts` compare événements, échéances, priorités et temps libre, et en tire des propositions :
conflits, planning du jour, reports, oublis. Ce sont des règles fixes, sans intelligence artificielle ni réseau : les mêmes
données donnent toujours les mêmes propositions (`organize.test.ts`). Le moteur n'écrit jamais dans la base ; seul
`useSuggestions.ts` applique une proposition, quand l'utilisateur l'accepte, et chaque geste s'annule. Les refus sont
gardés dans le réglage `organize_refused`, avec une date de péremption.

## Sauvegardes et confidentialité

`src/services/autoBackup.ts` garde une copie par jour d'utilisation (les 7 dernières) dans l'espace privé de
l'application, et dans un dossier Android si l'utilisateur en choisit un. L'état actuel est aussi copié juste avant
chaque restauration. Une application vide n'écrit jamais de copie, et une installation ne touche qu'à ses propres fichiers.

L'application n'a pas la permission d'accéder à internet (`blockedPermissions` dans `app.json`). Pour
`npm run android`, qui a besoin du réseau pour charger le code, retirer provisoirement `INTERNET` et
`ACCESS_NETWORK_STATE` de cette liste.

## Réglages

`src/features/settings/preferences.ts` contient toutes les préférences, leurs valeurs par défaut et leur contrôle à la
lecture. Pour en ajouter une : l'écrire là, puis une ligne dans la section de réglages concernée.

## Sons

Les ambiances et les signaux du mode Focus (`assets/sounds/`) sont des créations originales, calculées par
`python3 scripts/make_sounds.py` (numpy et ffmpeg) : aucun enregistrement, aucun droit, aucun service en ligne.
`src/services/soundscape.ts` les joue ; `useFocusEngine` les accorde au minuteur, qui se fie seulement à l'horloge
et continue donc même si le son échoue.

`patches/` corrige `expo-audio` (appliqué par `npm ci`) : la bibliothèque reconstruisait la notification de lecture
à chaque micro-coupure du son, au point de bloquer un appareil lent, et ne
gardait pas le processeur éveillé écran éteint. À revérifier à chaque mise à jour d'Expo.
Pour refaire ce fichier : `npx patch-package expo-audio --exclude '^android/build|package\.json$'`.

## Minuteur hors de l'application

`modules/live-timer` est un module Android local (Kotlin). Il affiche le minuteur Focus dans une notification qui
avance seule, avec un bouton pause, seulement quand l'application n'est pas à l'écran, et prévient à la fin, même si Android a fermé l'application. À partir d'Android 16,
elle devient une pastille dans la barre d'état et une barre sur l'écran verrouillé (« Live Updates »).
Une pause faite depuis la notification est gardée par le module jusqu'à ce que `src/services/liveTimer.ts`
l'enregistre dans la base : tout de suite si l'application est en mémoire, sinon à sa réouverture.

Samsung ne montre ces notifications qu'à partir de One UI 8.5, grâce à une clé non documentée
(`SAMSUNG_LIVE` dans `TimerNotification.kt`) : à revérifier après une grande mise à jour de One UI.

## Apparence

Les écrans n'utilisent que les couleurs, polices et espacements de `src/theme/index.ts`.
Les polices sont Plus Jakarta Sans (titres) et Geist (textes) ; les icônes viennent de Lucide, réduites à celles utilisées
(`assets/fonts/lucide.ttf` et `src/components/iconGlyphs.ts`). Pour en ajouter une, refaire les deux à partir de la police
complète du paquet `lucide-static` avec `pyftsubset` (fonttools). Les icônes d'habitude sont dans `src/features/habits/icons.ts`.

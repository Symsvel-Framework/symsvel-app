# Intégration continue

Depuis le 22/11/2026, la CI des dépôts publics SymSvel s'exécute sur **GitHub-hosted Ubuntu 24.04**, sans runner local. `.github/workflows/ci.yml` utilise Node.js 24, npm et Chromium/Playwright avec ses dépendances système ; déclencheurs : push sur `dev` et `main`, PR vers `dev` et `main` et déclenchement manuel. `ci.yml.stub` est une archive inactive.

Les runners auto-hébergés du mainteneur restent réservés aux dépôts privés `symsvel-packages` et `symsvel-recipes`. Les validations CI ne remplacent pas les crash-tests locaux.

## Releases sur GitHub-hosted (22/11/2026)

La publication de tags `vX.Y.Z` par `.github/workflows/release.yml` s'exécute sur GitHub-hosted Ubuntu 24.04. Elle conserve Node.js 24 et Playwright avec `--with-deps`, la vérification du tag, les contrôles existants et la création de GitHub Release via `actions/github-script@v7`. Aucun tag n'a été créé durant cette migration ; la validation d'une release réelle reste nécessaire.

## Première release fonctionnelle (20/11/2026)

Le libellé historique « Aucun changement fonctionnel » est remplacé par des notes générées à partir des changements réels. La QA doit précéder la GitHub Release, déclenchée exclusivement par un tag Git vérifié. Le CT final sans `--dev` est distinct des quatre CT de développement.

## Correctif du workflow de publication App (20/11/2026)

Le premier tag `v1.1.0` a échoué dans le job de release : `npm run qa` exécute `prettier --check .` et a trouvé 20 fichiers non formatés. La CI des branches réussissait car son workflow exécute explicitement `npm run format` avant `npm run qa`. Le workflow de release applique désormais la **même préparation que la CI** avant ses contrôles, sans changer le build ni les dépendances. Le tag `v1.1.0` reste immuable : après CI verte et inspection du job, publier une nouvelle version corrective `v1.1.1`, sans déplacer ou supprimer le tag historique. Le statut de la release n'est acquis qu'après QA et publication GitHub réussies.


### Variables publiques du client Vite (22/11/2026)

Les clients SvelteKit lisent `import.meta.env.PUBLIC_API_URL`. Vite ne publie
pas `PUBLIC_*` via `import.meta.env` par défaut ; le projet utilise
`envPrefix: ['VITE_', 'PUBLIC_']` dans `vite.config.ts` pour respecter
le préfixe public du contrat SymSvel. Les URL sont des données publiques,
jamais des secrets. Les CD de projets doivent passer `PUBLIC_API_URL`
pendant le build, et non au runtime du serveur statique.

## Branding public du projet

Le layout racine fournit un store par instance via `provideProjectBrand()`. Une requête anonyme à `/apiopen/project` est effectuée après hydratation. Les routes et composants appellent `getProjectBrand()` lors de leur initialisation, puis affichent `$brandName` dans les titres et les en-têtes. Login, dashboard, récupération et vérification d'adresse partagent le store lors des navigations. Le nom `SymSvel` sert uniquement de repli. La CI couvre la navigation et le repli par Playwright ; le CT doit vérifier le nom réel du projet après déploiement. Le build statique utilise `PUBLIC_API_URL` pour l'origine Back.

## Choix du mot de passe

Le composant natif `lib/password/PasswordFeedback.svelte` affiche en FR/EN les cinq critères de création (12 caractères Unicode minimum, majuscule, minuscule, chiffre et symbole ou ponctuation), rouge/vert avec marque textuelle, et une jauge indicative. `passwordStrength().valid` applique ces critères et les garde-fous UTF-8 (1024 octets maximum, sans NUL). Les tests unitaires couvrent les limites et les classes Unicode. Le parcours reset l'utilise ; les modules App doivent consommer le même composant. Auth reste l'autorité serveur ; aucun changement aux connexions avec un ancien mot de passe.

## Shell App et routes de modules

Le layout racine conserve le shell authentifié lors de la navigation entre les routes privées, y compris `/profile` fourni par Users. Les parcours publics (connexion, inscription, activation, récupération, confirmations et challenge 2FA) restent hors shell. Le shell hôte vérifie la session via `currentApp`, sans modifier la politique de session Auth en mémoire. Les modules ne fournissent que le contenu de leur page. Les tests de classification des routes et de navigation protègent ce contrat ; la CI Users vérifie le profil assemblé.

La route temporaire `/ct-remote`, utilisée pour le CT de mise à jour des composants, n’est plus distribuée. Le moteur natif retire le fichier installé s’il n’a pas été modifié localement ; les scénarios de mise à jour continuent d’utiliser leurs propres fixtures isolées dans Tooling.

## Point de montage confidentialité facultatif (28/11/2026)

Le layout app monte au plus une fois l'entrée native `src/lib/modules/gdpr/Runtime.svelte` lorsqu'elle est synchronisée par Tooling. Le glob Vite exact fonctionne aussi sans GDPR installé ; aucune importation statique obligatoire, aucun SDK, appel de consentement ou logique métier dans le layout. Le scope app est fixé par l'hôte et la langue provient de la langue UI App ou du navigateur, avec fallback EN. Le layout reste propriété de l'hôte : le module ne l'écrase pas. La CI hôte vérifie le build autonome ; la CI GDPR doit vérifier le build assemblé et le point de montage réel avant intégration. BO inchangé.

## CI and dependency maintenance (2026-11-29)

Pushes to `dev` and `main`, pull requests targeting either branch (opened, synchronize, reopened), and manual dispatch run the existing QA. Feature-branch pushes no longer duplicate PR checks; superseded executions of the same ref are cancelled. A dev-to-main promotion may intentionally validate both the dev commit and the PR merge ref. Release and deployment workflows are unchanged.

The installed npm lockfile is audited with `npm audit --audit-level=low` before the existing build, type checks, lint and browser tests. No vulnerability is ignored. Weekly Dependabot maintenance groups npm and GitHub Actions updates targeting dev. Major upgrades remain explicit compatibility reviews. No automatic merge. The config becomes active on the default branch; confirm acceptance and the first run after promotion. Security updates use the default branch and are not constrained by the version-update PR limit. Coordinate bot PRs with the one-open-PR-per-repository rule. CI does not replace local CT.

### Qualified npm security update

The blocking npm audit exposed vulnerable SvelteKit, static adapter and lint-tool dependencies. The lockfile was regenerated with `npm audit fix --package-lock-only --ignore-scripts` (no `--force`), then validated on an isolated qualification branch with `npm ci`, a blocking audit, formatting, Chromium, QA and the static build check. Direct dependency constraints remain unchanged. The transitive minimatch upgrade from 10 to 11 follows the updated ESLint and TypeScript ESLint requirements. Only the qualified lockfile is integrated; the temporary qualification workflow is not included on dev.

## English fallback

The App resolver uses the requested normalized base ISO code, then English. Within each candidate language, published overrides, legacy translations and module sources keep their existing priority. Auth and password copy remain bilingual even when no module dictionaries have been assembled. The browser locale and explicitly selected UI language still win; no account language or project customization is rewritten. The API locale defaults to English only when no valid browser language is available. Tests cover French regional locales, unknown locales and absent languages. No session or API contracts change.

## Connexion externe App (29/11/2026)

Le transport natif session.ts expose loginExternalApp(provider, code, state, browserProof) : validation des entrées puis même opération de session que loginApp (verrou navigateur, génération, 2FA, cookie HttpOnly, validation /me, aucun refresh en JS). Les modules ne gèrent pas les tokens. Login monte les composants facultatifs synchronisés lib/modules/*/LoginAction.svelte, props disabled et onBusyChange ; aucun import obligatoire ni appel fournisseur si le module est absent. Les callbacks exacts /google-login/callback et /facebook-login/callback restent publics, hors shell et hors runtime GDPR/Tracking, avec meta referrer no-referrer ; le module doit encore retirer les paramètres immédiatement et ne jamais charger de SDK externe sur cette route. Ce lot hôte n'installe aucune route ni aucun bouton de fournisseur : Google et Facebook réutilisent le même transport et le point de montage ; l'assemblage natif des modules et les CT navigateur réels restent à faire. Lorsque Tracking a déjà exécuté un SDK, le mécanisme de navigation complète existant de GDPR/Tracking remplace le document avant le callback ; aucun mécanisme parallèle dans App. Tests unitaires session, preuve invalide, 2FA, supersession/logout et classification des routes. La qualification de la branche feature étant verte, le déclencheur temporaire `feat/external-app-login` est retiré lors de l'intégration par avance rapide sur `dev`. La PR dev → main reste en draft jusqu'aux CT.

## Protection HTTP du callback OAuth

L'App statique fournit une règle Apache 2.4 dans static/.htaccess : lorsque mod_headers est chargé, les callbacks Google et Facebook reçoivent Referrer-Policy: no-referrer dès la réponse HTTP, y compris après le fallback interne index.html. La condition utilise la ligne de requête originale décodée et les chemins exacts /google-login/callback et /facebook-login/callback (slash final facultatif) ; les autres routes ne sont pas modifiées. Les installations App existantes sans mod_headers restent fonctionnelles, mais ce module Apache doit être activé et AllowOverride FileInfo (ou All) autorisé avant d'activer Google Login ou Facebook Login. La balise meta du layout reste une défense complémentaire, pas un substitut à l'en-tête HTTP. Ne pas journaliser les paramètres OAuth dans les accès du serveur/proxy.

Pour Nginx, intégrer au vhost App une location dédiée (adapter les en-têtes de sécurité déjà présents : add_header dans une location peut annuler leur héritage) :

```nginx
location ~ ^/(google-login|facebook-login)/callback/?$ {
    add_header Referrer-Policy "no-referrer" always;
    try_files /index.html =404;
}
```

Le fichier index.html doit être résolu dans cette location et non par un nouveau fallback interne qui ferait perdre l'en-tête. Ne pas remplacer la configuration globale du projet. Les autres serveurs/CDN doivent garantir le même en-tête sur la réponse initiale du callback. Vérifier l'URL déployée avec curl sur un code/state fictif, avec et sans query string, et les en-têtes de sécurité existants. La CI vérifie le build Apache avec un serveur local isolé (scripts/check-oauth-referrer.sh), en testant également les routes voisines ; la configuration Nginx et les hébergements réels restent à valider au CT. Aucun changement de la politique cookie ou du backend.

### Native external authentication callbacks (EN)

App classifies only `/google-login/callback` and `/facebook-login/callback` (optional trailing slash) as external public callbacks, using the same predicate for the public shell and privacy runtime exclusion. The existing native GDPR/Tracking full-document navigation remains responsible for retiring previously executed SDKs. Providers share the native browser session transport and optional login action mount; no provider runtime is embedded in App. The distributed Apache rule and the documented Nginx location protect both callback responses with `Referrer-Policy: no-referrer`; Apache integration checks include query strings, encoded paths and neighboring non-callback routes. Enable mod_headers and appropriate overrides on Apache, preserve inherited security headers on Nginx and redact OAuth query parameters from server/proxy logs. The assembled providers, actual deployed headers and real OAuth flows still require CT.

The qualified feature is integrated into `dev` by fast-forward, with the temporary feature push trigger removed. The existing promotion PR remains a draft until local CT.

## Modèle de CD projet / Project deployment template (2026-12-01)

FR : `.github/workflows/deploy.yml.stub` remplace l'ancien fichier `deploy.yml.exemple`, initialement à contenu identique. Le clone natif du composant le livre sans activation. Avant le premier push du projet, configurer `PUBLIC_API_URL` et `DEPLOY_PATH` (voir le garde-fou ci-dessous) et, si souhaité, le nom du workflow et son groupe de concurrence. Configurer les secrets GitHub `SSH_HOST`, `SSH_USER`, `SSH_PORT`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS` sur le dépôt projet. Renommer en `deploy.yml`, puis pousser sur la branche `main` utilisée par Setup. Le workflow accepte exclusivement `workflow_dispatch` : un push ne lance pas de déploiement. La vérification de la clé hôte SSH reste stricte. Attention : rsync avec `--delete` ne doit cibler qu'un répertoire de publication dédié aux fichiers statiques. Ne pas copier les secrets dans le dépôt. La CD réelle est à valider au CT.

EN: `.github/workflows/deploy.yml.stub` replaces `deploy.yml.exemple` originally without changing its content. Native component installation delivers the inactive template. Before the first project push, configure `PUBLIC_API_URL` and `DEPLOY_PATH` (see the guard below), and optionally the workflow name and concurrency group. Configure the five GitHub SSH secrets listed above, rename to `deploy.yml`, and push to the project `main` branch used by Setup. Only manual/API workflow dispatch is enabled, never push-triggered deployment. Strict SSH host verification is retained. The rsync deletion target must contain only dedicated static publication files. Never commit secrets. Actual deployment remains part of CT.

## Correctif de sécurité npm / npm security update (2026-12-01)

FR : les audits CI ont détecté l'avis critique GHSA-ghv9-86vm-4v8m sur cross-spawn 7.0.6. La qualification isolée [46658250082](https://github.com/Symsvel-Framework/symsvel-bo/actions/runs/46658250082) a utilisé `npm update cross-spawn --package-lock-only --ignore-scripts --no-audit --no-fund`, puis `npm ci`, audit bloquant, formatage, Chromium, QA complète et vérification du build et du stub CD inactif. Les trois interfaces sont vertes, zéro vulnérabilité signalée par l'audit. Seule l'entrée transitive cross-spawn passe à 7.1.2 dans le lockfile ; aucune contrainte directe, aucun contournement de l'audit ni changement de workflow actif. La CI dev post-intégration et le CT projet restent requis.

EN: the blocking audit detected critical advisory GHSA-ghv9-86vm-4v8m in cross-spawn 7.0.6. Isolated qualification run 46658250082 resolved only this transitive dependency, then passed npm ci, blocking audit, formatting, Chromium, full QA, static build and inactive CD stub checks on all three interfaces. Only the cross-spawn lock entry changes to 7.1.2. No direct dependency constraint, active workflow or audit policy changes. Post-integration dev CI and project CT remain required.

## Workflow de déploiement du projet / Project deployment workflow

FR : le squelette exclut les workflows internes au framework. Après avoir renommé `.github/workflows/deploy.yml.stub` en `deploy.yml` et configuré la destination, ajouter et commiter le fichier actif normalement, sans `git add -f`. Vérifier sa présence avec `git ls-files .github/workflows/deploy.yml` après ajout ; le Setup ne peut déclencher qu'un workflow publié sur la branche par défaut du dépôt projet. La CI teste les règles d'exclusion Git avec `git check-ignore --no-index`.

EN: the template ignores framework-only workflows. After renaming `.github/workflows/deploy.yml.stub` to `deploy.yml` and configuring the destination, stage and commit the active file normally without `git add -f`. Verify it with `git ls-files .github/workflows/deploy.yml` after staging; Setup can only dispatch a workflow published on the project's default branch. CI checks the ignore rules with `git check-ignore --no-index`.

## Correctif sécurité ws / ws security fix (2026-12-02)

FR : GHSA-37g9-w4hg-h9qr (CVE-2026-140009) : dépendance transitive de développement de Vitest Browser, ws 8.22.0 remplacé par 8.23.0 dans le lockfile, sans modification de package.json. Le contrôle npm audit --audit-level=low et la QA complète restent obligatoires ; npm ci doit vérifier l'intégrité de l'archive. Aucun contournement de l'audit.

EN: GHSA-37g9-w4hg-h9qr (CVE-2026-140009): Vitest Browser transitive development dependency ws 8.22.0 updated to 8.23.0 in the lockfile, without changing package.json. npm audit --audit-level=low and full QA remain mandatory; npm ci must verify archive integrity. No audit bypass.

FR : les tests App de maintenance vérifient les deux modes, l'absence de renouvellement Auth pendant l'écran autonome, le retour après sonde positive, les dictionnaires natifs et les réponses tardives. Les runtimes optionnels ne sont pas montés pendant l'écran. CT réel et qualification avec modules optionnels installés requis.

EN: App maintenance tests cover both modes, no Auth refresh during the standalone screen, recovery after a positive probe, native dictionaries and late responses. Optional runtimes are not mounted during the screen. Real CT and qualification with optional modules installed are required.


FR : un booléen de maintenance explicitement vrai sans mode reconnu donne l'état `active`, distinct d'une disponibilité inconnue. Les trois interfaces affichent alors la page autonome ; seule une maintenance explicitement fonctionnelle permet l'exception de gestion BO. Une réponse API ordinaire ne réduit pas un blocage confirmé ; une sonde fraîche est nécessaire. Tests unitaires de régression ajoutés ; CT conjoint encore requis.

EN: an explicit true maintenance flag without a recognized mode yields `active`, distinct from unknown availability. All three interfaces show the standalone page; only explicit functional maintenance allows the BO management exception. An ordinary API response cannot reduce a confirmed restriction; a fresh probe is required. Regression unit tests added; joint CT remains required.


## Avatar facultatif du shell App / Optional App shell avatar

FR : le shell authentifié monte uniquement le composant Users synchronisé `lib/modules/users/AccountAvatar.svelte` lorsqu'il est disponible et que l'identité App a été vérifiée. Le point de montage est situé dans le lien Mon profil et indexé par l'identifiant de session ; le composant est démonté lors de la fermeture du shell. L'hôte ne demande aucun document, ne conserve aucune URL Blob et ne connaît ni politique d'upload ni relation métier. Users fournit l'affichage décoratif et la mise à jour ; aucune dépendance statique obligatoire ni appel avatar dans l'App autonome. Le libellé de navigation existant reste accessible. Tests hôte : point de montage, navigation, login/reload/logout et absence d'appel avatar sans le module. Qualification assemblée et CT réel dans Users.

EN: the authenticated shell mounts the synchronized Users component `lib/modules/users/AccountAvatar.svelte` only if available and the App identity has been verified. The mount sits inside the profile link and is keyed by session identity; closing the shell unmounts the component. The host requests no documents, stores no Blob URL and knows neither upload policy nor business relationship. Users provides decorative rendering and updates; the standalone App has no mandatory static dependency or avatar request. The existing accessible navigation label is preserved. Host tests cover the mount, navigation, login/reload/logout and absence of avatar calls without the module. Assembled qualification and real crash tests belong to Users.


FR : le test du point de montage accepte la notation explicite et la notation raccourcie des props Svelte, normalisée par Prettier en CI. Il vérifie toujours la transmission de la langue et de l'identité. Aucun changement runtime.

EN: the mount-point test accepts both explicit and shorthand Svelte props, as normalized by Prettier in CI. It still verifies language and identity propagation. No runtime change.

## Correctif minimatch / minimatch security update

FR : `minimatch` est verrouillé en 11.0.10 (GHSA-3924-r96c-gp9w) via `npm update minimatch --package-lock-only --ignore-scripts --no-audit --no-fund`. La CI conserve `npm ci` et `npm audit --audit-level=low`, suivis des contrôles habituels. Aucun changement de contrainte de dépendance directe.

EN: `minimatch` is locked to 11.0.10 (GHSA-3924-r96c-gp9w) using the targeted npm lock update above. CI retains `npm ci`, `npm audit --audit-level=low` and the existing checks. No direct dependency constraint change.

## Menus natifs / Native menus

FR : le layout charge facultativement MenuOutlet par glob exact pour shell.main et shell.footer, après les contrôles de maintenance. Le shell authentifié ajoute shell.sidebar et shell.topbar sans retirer tableau de bord, profil ou déconnexion. Les menus publics sont montés uniquement sur l’accueil, /privacy et la route exacte /pages/[locale]/[slug], accessible sans session ; aucune extension de la liste des routes OAuth, de récupération ou de validation. Les menus suivent la langue ISO exacte de la page rédactionnelle, sinon la langue UI normalisée ; aucune langue rédactionnelle de remplacement. Sans module ou menu disponible, l'interface native reste utilisable. La CI séparée assemble les véritables modules Menus et Contents épinglés et exécute des tests navigateur, sans distribuer de fixtures ni de dépendance npm supplémentaire.

EN: layout optionally loads MenuOutlet through an exact glob for shell.main and shell.footer after maintenance checks. Authenticated shell adds shell.sidebar and shell.topbar without removing dashboard, profile or logout. Public menus mount only on home, /privacy and exact anonymous /pages/[locale]/[slug] route; OAuth, recovery and verification routes are not extended. Menus use exact editorial URL language or normalized UI language, never alternate editorial content. Native interface remains available without the module or a usable menu. Separate CI assembles the pinned actual Menus and Contents modules and runs browser tests without shipping fixtures or adding npm dependencies.

## Protection de la CD statique / Static deployment guard (2026-12-13)

FR : dans `deploy.yml.stub`, modifier uniquement les deux variables du job `PUBLIC_API_URL` (origine HTTPS réelle) et `DEPLOY_PATH` (répertoire absolu dédié à cette interface). Le build et son contrôle utilisent la même URL, rsync utilise le même chemin validé. Le précontrôle échoue avant le checkout, le build et SSH si les valeurs sont absentes, d'exemple ou manifestement invalides (dont traversée de répertoires). Les diagnostics suivent la locale du runner, avec repli EN. Aucun changement de secrets, de déclenchement ou de transport. Les tests exécutent le vrai bloc de contrôle du stub et vérifient les diagnostics FR/EN. La destination doit rester exclusivement réservée à la publication statique ; les droits et la destination réelle sont à qualifier au CT.

EN: customize only the job-level `PUBLIC_API_URL` (real HTTPS origin) and `DEPLOY_PATH` (dedicated absolute interface directory) in `deploy.yml.stub`. The build and its check use the same URL; rsync uses the same validated path. Missing, example or clearly invalid values, including path traversal, fail before checkout, build or SSH. Diagnostics follow runner locale with EN fallback. Secrets, dispatch and transport are unchanged. Tests execute the actual template guard and check FR/EN diagnostics. The destination must be reserved exclusively for static publication; actual destination and permissions remain CT requirements.

## Maintenance npm — semver (2026-12-18)

FR : l’audit bloquant de la CI App après intégration de la PR de maintenance #17 a détecté GHSA-rfgr-cjwv-66j6 (ReDoS dans l’analyse des plages de versions de node-semver). App, BO et Front verrouillaient la dépendance transitive de développement `semver` en 7.8.5. Le correctif sur `dev` utilise `npm update semver --package-lock-only --ignore-scripts --no-audit --no-fund` et ne modifie que l’entrée `semver` (7.8.6, URL et intégrité). Les contraintes directes et `package.json` restent inchangés. `npm ci --ignore-scripts --no-audit --no-fund` et `npm audit --audit-level=low` ont réussi localement avec zéro vulnérabilité signalée ; la CI complète existante reste obligatoire, puis CT projet avant promotion stable. Aucun assouplissement de l’audit.

EN: the blocking App CI audit after maintenance PR #17 was merged detected GHSA-rfgr-cjwv-66j6 (ReDoS in node-semver range parsing). App, BO and Front locked the transitive development dependency `semver` at 7.8.5. The dev fix uses `npm update semver --package-lock-only --ignore-scripts --no-audit --no-fund` and changes only the `semver` entry (7.8.6, URL and integrity). Direct constraints and `package.json` remain unchanged. `npm ci --ignore-scripts --no-audit --no-fund` and `npm audit --audit-level=low` succeeded locally with zero reported vulnerabilities; full existing CI and project crash tests are still required before stable promotion. No audit bypass.

FR : rétroportage stable limité à l’entrée `semver` du verrou npm ; aucune autre dépendance ni fonctionnalité dev n’est promue. L’audit et la CI du candidat stable, puis le CT projet, restent requis.

EN: stable backport limited to the npm lock’s `semver` entry; no other dependency or dev feature is promoted. The stable candidate’s audit and CI, then project crash testing, are still required.

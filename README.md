# VoltCraft

VoltCraft est un simulateur web en français destiné au pré-dimensionnement de packs batteries et de leurs principaux éléments électriques.

Application statique construite avec React, TypeScript et Vite. Le déploiement de production est assuré par Cloudflare Pages.

**Application :** https://voltcraft-8zb.pages.dev/

## Fonctionnalités

- Assemblage de cellules en série et en parallèle.
- Estimation de la tension, de la capacité et de l'énergie nominales.
- Estimation de l'autonomie à partir des consommations déclarées.
- Vérifications de cohérence du BMS : chimie, groupes série, courants continus et de pointe, courant de charge et plage de tension.
- Pré-dimensionnement des câbles et des fusibles à partir des données renseignées.
- Estimation des courants d'entrée et de sortie d'un convertisseur DC-DC.
- Schéma de principe série/parallèle et profil indicatif de décharge.
- Installation comme application web (PWA) et accès hors ligne après un premier chargement réussi.

## Architecture

```text
.
├── public/
│   ├── favicon.svg
│   ├── manifest.webmanifest
│   ├── pwa-icon.svg
│   ├── robots.txt
│   ├── sitemap.xml
│   └── sw.js
├── src/
│   ├── calculators/
│   │   ├── electrical.ts
│   │   ├── electrical.test.mjs
│   │   └── README.md
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── tests/
│   └── e2e/
│       └── voltcraft.spec.ts
├── index.html
├── package.json
├── playwright.config.ts
└── vite.config.ts
```

- `src/App.tsx` : interface et orchestration des simulateurs.
- `src/calculators/electrical.ts` : fonctions de calcul indépendantes de l'interface.
- `src/calculators/electrical.test.mjs` : tests unitaires du moteur électrique.
- `tests/e2e/` : parcours navigateur Playwright.
- `public/sw.js` : cache de l'application et de ses ressources same-origin.
- `public/manifest.webmanifest` : métadonnées d'installation PWA.

## Développement

Prérequis : Node.js compatible avec les versions de Vite et TypeScript déclarées dans `package.json`.

Installation et lancement :

```bash
npm install
npm run dev
```

Commandes disponibles :

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` | Génération de production dans `dist/` |
| `npm run preview` | Prévisualisation du build |
| `npm run lint` | Vérification TypeScript sans émission |
| `npm test` | Tests unitaires du moteur électrique |

## Tests navigateur

Les simulations Playwright sont volontairement déclenchées manuellement depuis GitHub Actions : elles ne s'exécutent pas automatiquement à chaque push ou pull request.

Dans GitHub :
1. Ouvrir l'onglet **Actions**.
2. Sélectionner **Simulations navigateur VoltCraft**.
3. Cliquer sur **Run workflow**.
4. Laisser l'URL cible vide pour tester la production, ou renseigner une URL de prévisualisation Cloudflare.
5. Consulter le rapport et les artefacts du run.

La suite couvre les parcours de configuration, BMS, câbles/fusibles, convertisseur, réinitialisation, identifiants HTML, navigation mobile et fonctionnement hors ligne. Les projets Playwright ciblent Chromium, Firefox et WebKit.

## Déploiement

Cloudflare Pages est connecté au dépôt GitHub.

- Branche de production : `main`
- Commande de build : `npm run build`
- Répertoire de sortie : `dist`

Les branches de pull request disposent d'une prévisualisation Cloudflare. La fusion dans `main` déclenche le déploiement de production.

## Fonctionnement hors ligne

Le Service Worker est enregistré uniquement en production.

- Le premier chargement doit être effectué avec une connexion réseau.
- L'application et son manifeste sont mis en cache à l'installation du Service Worker.
- Les ressources statiques same-origin sont mises en cache lors de leur première requête.
- Les navigations privilégient le réseau et utilisent la page mise en cache si le réseau échoue.
- Les requêtes non-GET, les API sous `/api/` et les ressources d'autres origines ne sont pas mises en cache.

Après le premier chargement réussi, ouvrir l'application au moins une fois en ligne puis vérifier le rechargement en mode hors connexion. Une mise à jour du Service Worker remplace les anciens caches VoltCraft lors de son activation.

## Limites et sécurité

VoltCraft fournit des **estimations de pré-dimensionnement**, pas une validation d'installation électrique ni une certification de pack batterie.

- La capacité réelle et l'autonomie dépendent notamment de la température, du vieillissement, de la charge et des caractéristiques des cellules.
- Le courant continu est estimé à puissance constante, avec un rendement système conventionnel de 90 %, à la tension minimale du pack pour vérifier le BMS, les câbles et les fusibles. Les charges résistives, pertes propres à chaque convertisseur et pointes de démarrage ne sont pas modélisées.
- L'intensité admissible d'un câble ne peut pas être déduite de sa seule section : vérifier les conditions de pose et la documentation du fabricant.
- Le choix d'un fusible doit aussi tenir compte du conducteur, du pouvoir de coupure, du courant de court-circuit et des prescriptions du fabricant.
- La compatibilité du BMS dépend des limites réelles des cellules et du BMS, de la chimie, de la topologie et des conditions thermiques.
- Le schéma affiché est un schéma de principe série/parallèle ; il ne représente pas à lui seul les protections, le BMS, l'équilibrage ni tous les détails de raccordement.

Toujours vérifier les fiches techniques des composants et faire valider une conception réelle par une personne qualifiée.

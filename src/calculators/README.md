# Moteur de calcul électrique VoltCraft

Les fonctions de `electrical.ts` sont pures : elles ne dépendent ni de React ni du navigateur.

## Conventions

- Les longueurs de câble sont des longueurs aller simple ; la résistance est calculée sur l'aller-retour.
- La résistivité utilisée est une approximation à 20 °C (cuivre : 0,0175 ; aluminium : 0,0282 Ω·mm²/m). Les températures réelles augmentent la résistance.
- La chute de tension est calculée en courant continu, sans tenir compte des résistances de contacts, fusibles, cosses ou connexions.
- L'intensité admissible d'un câble n'est volontairement pas déduite de sa section : elle dépend du mode de pose, de l'isolant, du regroupement, de la température et des normes applicables.
- Le calibre de fusible proposé est une aide au choix, jamais une validation. Il faut vérifier la protection du conducteur, le pouvoir de coupure, le courant de court-circuit et les prescriptions du fabricant.
- Le BMS doit être choisi selon la chimie, le nombre de groupes série, les limites de courant des cellules, les pointes et les conditions thermiques.
- L'autonomie est une estimation énergétique. Elle ne modélise pas la courbe réelle de décharge, la température, le vieillissement ni les effets de Peukert pour le plomb.

Ces résultats ne remplacent pas une conception, une vérification normative ni les fiches techniques des composants. Ne pas utiliser une recommandation isolée pour construire ou protéger un pack batterie.

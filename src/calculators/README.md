# Moteur de calcul électrique VoltCraft

Les fonctions de `electrical.ts` sont pures : elles ne dépendent ni de React ni du navigateur.

## Conventions

- Les longueurs de câble sont des longueurs aller simple ; la résistance est calculée sur l'aller-retour.
- La résistivité utilisée est une approximation à 20 °C (cuivre : 0,0175 ; aluminium : 0,0282 Ω·mm²/m). Les températures réelles augmentent la résistance.
- La chute de tension est calculée en courant continu, sans tenir compte des résistances de contacts, fusibles, cosses ou connexions.
- L'intensité admissible d'un câble n'est volontairement pas déduite de sa section : elle dépend du mode de pose, de l'isolant, du regroupement, de la température et des normes applicables.
- Le calibre de fusible proposé est une aide au choix, jamais une validation. Il faut vérifier la protection du conducteur, le pouvoir de coupure, le courant de court-circuit et les prescriptions du fabricant.
- Le courant continu des charges est estimé à puissance constante, avec un rendement système réglable dans l'interface (90 % par défaut, plage 70 à 100 %), à la tension minimale du pack pour vérifier le BMS, les câbles et les fusibles. Le courant nominal est affiché séparément. Le même rendement est appliqué à l'énergie utilisable et à l'autonomie estimée. Cette approximation ne modélise pas chaque convertisseur ni les charges résistives ; les appels de courant au démarrage et les pointes transitoires doivent être renseignés à part.
- La profondeur de décharge utilisable est réglable dans l'interface (valeurs initiales indicatives : 50 % pour les profils plomb, 90 % pour LiFePO4 et 80 % pour les autres profils). Elle doit être ajustée selon les limites du fabricant et l'usage prévu.
- Le courant continu maximal des cellules peut être fourni directement en ampères ou calculé depuis le taux C fabricant (capacité nominale de la cellule en Ah × taux C). Si les deux sont renseignés, la limite la plus faible est retenue ; le taux C doit correspondre à une spécification continue, pas à une valeur de pointe.
- Pour les batteries monoblocs plomb, LiFePO4 12 V et les batteries 6 V, les limites fabricant de décharge et de charge se renseignent directement en ampères. Elles sont comparées aux courants estimés sans afficher de réglages BMS externe ; pour plusieurs batteries en série, le courant est identique dans chaque batterie.
- L'autonomie est une estimation énergétique. Elle ne modélise pas la courbe réelle de décharge, la température, le vieillissement ni les effets de Peukert pour le plomb.

Ces résultats ne remplacent pas une conception, une vérification normative ni les fiches techniques des composants. Ne pas utiliser une recommandation isolée pour construire ou protéger un pack batterie.

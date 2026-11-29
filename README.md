# Atlas Points

Un puzzle quotidien de géographie et de données. Chaque jour, deux indicateurs
réels (PIB par habitant, espérance de vie, CO₂, densité…) forment un graphique :
placez six pays là où vous pensez qu'ils se trouvent, validez, puis découvrez
leurs vraies positions et votre score sur 100.

**Jouer :** https://iamjaypi.github.io/first-project-with-claude/

## Fonctionnement

- **Un puzzle par jour**, le même pour tout le monde. Il est calculé dans le navigateur à partir de la date (générateur pseudo-aléatoire à graine fixe), sans serveur.
- **Difficulté selon le jour** : facile le lundi et le mardi, moyen du mercredi au vendredi, difficile le week-end. Plus c'est difficile, moins les pays sont peuplés et connus.
- **Score** : chaque pays rapporte jusqu'à 100 points selon la distance entre votre point et la vraie position (en coordonnées normalisées du graphique, donc en log quand l'axe est logarithmique). Le score final est la moyenne des six pays.
- **Archives** : les flèches ‹ › permettent de rejouer les puzzles précédents.
- Interface en français et en anglais, thème clair ou sombre, jouable à la souris, au doigt et au clavier.

## Architecture

```
index.html              page unique
assets/
  css/style.css         styles (variables de thème clair / sombre)
  img/icon.svg          icône
  js/
    main.js             point d'entrée : chargement, interface, résultats
    puzzle.js           génération déterministe du puzzle du jour, score
    chart.js            graphique SVG, glisser-déposer, animation de correction
    scale.js            échelles linéaires / log, graduations, formatage
    i18n.js             textes FR / EN
    storage.js          résultats et préférences (localStorage)
data/atlas.json         données compilées (générées, ne pas éditer à la main)
scripts/build_data.py   télécharge et compile les données Our World in Data
```

Aucune dépendance ni étape de compilation : ce sont des modules ES servis tels quels.

## Développement

```bash
# servir le site en local (les modules ES ne marchent pas en file://)
python3 -m http.server 8000
# puis ouvrir http://localhost:8000

# régénérer les données (bibliothèque standard Python uniquement)
python3 scripts/build_data.py
```

Pour ajouter un indicateur, ajoutez une ligne à `INDICATORS` dans
[scripts/build_data.py](scripts/build_data.py) (identifiant du graphique OWID et
nom de la colonne), puis relancez le script.

## Données et licences

- Indicateurs : [Our World in Data](https://ourworldindata.org) (CC BY 4.0), qui reprend la Banque mondiale, l'ONU, l'OMS, le Global Carbon Project, etc. Année la plus récente avec une bonne couverture, jusqu'à 2022.
- Noms et codes des pays : [mledoze/countries](https://github.com/mledoze/countries) (ODbL).
- Drapeaux : [flagcdn.com](https://flagcdn.com).

// Interface strings. Indicator and country names live in data/atlas.json.

const STRINGS = {
  fr: {
    puzzle: (n) => `Puzzle n° ${n}`,
    easy: "Facile",
    medium: "Moyen",
    hard: "Difficile",
    instructions: "Glissez chaque pays à sa place sur le graphique (ou touchez un pays, puis le graphique). Un seul essai !",
    remaining: (n) => (n === 0 ? "Tous les pays sont placés" : `Encore ${n} pays à placer`),
    submit: "Valider",
    keyboard: "Au clavier : Tab pour choisir un pays, Entrée pour le poser au centre, flèches pour le déplacer (Maj : grands pas), Suppr pour le retirer.",
    yourScore: "Votre score",
    share: "Partager",
    copied: "Résultat copié !",
    country: "Pays",
    points: "Points",
    howToPlay: "Comment jouer",
    stats: "Statistiques",
    close: "Fermer",
    footerData: "Données : Our World in Data (CC BY 4.0)",
    sourceCode: "Code source",
    logScale: "échelle log",
    sources: "Sources",
    year: (y) => `données ${y}`,
    played: "Parties",
    average: "Score moyen",
    best: "Meilleur",
    alreadyPlayed: "Déjà joué : voici votre résultat.",
    loadError: "Impossible de charger les données.",
    help: `
      <p>Chaque jour, deux indicateurs réels (PIB, espérance de vie, CO₂…) forment un graphique.</p>
      <ol>
        <li>Placez les six pays là où vous pensez qu'ils se trouvent.</li>
        <li>Validez : leurs vraies positions apparaissent.</li>
        <li>Chaque pays rapporte jusqu'à 100 points selon votre précision ; le score final est la moyenne.</li>
      </ol>
      <p>Un nouveau puzzle chaque jour à minuit, le même pour tout le monde. Les flèches ‹ › permettent de rejouer les puzzles précédents.</p>
      <p>Certains axes utilisent une <b>échelle logarithmique</b> : chaque graduation multiplie la valeur par 10.</p>`,
  },
  en: {
    puzzle: (n) => `Puzzle #${n}`,
    easy: "Easy",
    medium: "Medium",
    hard: "Hard",
    instructions: "Drag each country to its spot on the chart (or tap a country, then the chart). One try only!",
    remaining: (n) => (n === 0 ? "All countries placed" : `${n} ${n === 1 ? "country" : "countries"} left to place`),
    submit: "Submit",
    keyboard: "Keyboard: Tab to pick a country, Enter to drop it in the centre, arrows to move it (Shift: big steps), Delete to remove it.",
    yourScore: "Your score",
    share: "Share",
    copied: "Result copied!",
    country: "Country",
    points: "Points",
    howToPlay: "How to play",
    stats: "Statistics",
    close: "Close",
    footerData: "Data: Our World in Data (CC BY 4.0)",
    sourceCode: "Source code",
    logScale: "log scale",
    sources: "Sources",
    year: (y) => `${y} data`,
    played: "Played",
    average: "Average",
    best: "Best",
    alreadyPlayed: "Already played: here is your result.",
    loadError: "Could not load the data.",
    help: `
      <p>Every day, two real indicators (GDP, life expectancy, CO₂…) form a chart.</p>
      <ol>
        <li>Place the six countries where you think they belong.</li>
        <li>Submit: their true positions are revealed.</li>
        <li>Each country earns up to 100 points depending on accuracy; your score is the average.</li>
      </ol>
      <p>A new puzzle every day at midnight, the same for everyone. Use the ‹ › arrows to replay past puzzles.</p>
      <p>Some axes use a <b>log scale</b>: each tick multiplies the value by 10.</p>`,
  },
};

export const LANGS = Object.keys(STRINGS);

export function pickLang() {
  const fromUrl = new URLSearchParams(location.search).get("lang");
  if (LANGS.includes(fromUrl)) return fromUrl;
  try {
    const saved = localStorage.getItem("atlas-points:lang");
    if (LANGS.includes(saved)) return saved;
  } catch (e) { /* storage unavailable */ }
  return navigator.language?.toLowerCase().startsWith("en") ? "en" : "fr";
}

export function t(lang, key, ...args) {
  const v = STRINGS[lang][key] ?? STRINGS.fr[key];
  return typeof v === "function" ? v(...args) : v;
}

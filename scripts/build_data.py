#!/usr/bin/env python3
"""Build data/atlas.json from Our World in Data indicators.

Usage:  python3 scripts/build_data.py

Only the Python standard library is needed. Downloaded CSVs are cached in
scripts/.cache/ (git-ignored); delete it to force a fresh download.
"""

import csv
import io
import json
import math
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts" / ".cache"
OUT = ROOT / "data" / "atlas.json"

OWID_URL = "https://ourworldindata.org/grapher/{slug}.csv?v=1&csvType=full&useColumnShortNames=true"
COUNTRIES_URL = "https://cdn.jsdelivr.net/gh/mledoze/countries@master/countries.json"

MAX_YEAR = 2022          # keep data stable and well covered
MIN_COVERAGE = 140       # a year must cover at least this many countries
EXCLUDE = {"VAT"}        # Vatican: extreme values on almost every indicator
OUTLIER_IQR = 3.0        # drop values this many IQRs beyond the quartiles

# id, OWID slug, column, log scale, decimals, labels
INDICATORS = [
    ("gdp", "gdp-per-capita-worldbank", "ny_gdp_pcap_pp_kd", True, 0,
     {"fr": "PIB par habitant", "en": "GDP per capita"},
     {"fr": "$ PPA constants 2021", "en": "constant 2021 PPP $"}),
    ("life", "life-expectancy", "life_expectancy_0", False, 1,
     {"fr": "Espérance de vie", "en": "Life expectancy"},
     {"fr": "années", "en": "years"}),
    ("co2", "co-emissions-per-capita", "emissions_total_per_capita", True, 2,
     {"fr": "CO₂ par habitant", "en": "CO₂ per capita"},
     {"fr": "tonnes / an", "en": "tonnes / year"}),
    ("density", "population-density", "population_density", True, 0,
     {"fr": "Densité de population", "en": "Population density"},
     {"fr": "hab. / km²", "en": "people / km²"}),
    ("urban", "share-of-population-urban", "share__area_type_urban__data_type_estimates", False, 0,
     {"fr": "Population urbaine", "en": "Urban population"},
     {"fr": "% de la population", "en": "% of population"}),
    ("child", "child-mortality", "child_mortality_rate", True, 1,
     {"fr": "Mortalité avant 5 ans", "en": "Under-5 mortality"},
     {"fr": "% des naissances", "en": "% of births"}),
    ("fertility", "children-per-woman-un", "fertility_rate__sex_all__age_all__variant_estimates", False, 1,
     {"fr": "Enfants par femme", "en": "Children per woman"},
     {"fr": "indice de fécondité", "en": "fertility rate"}),
    ("internet", "share-of-individuals-using-the-internet", "it_net_user_zs", False, 0,
     {"fr": "Utilisateurs d'internet", "en": "Internet users"},
     {"fr": "% de la population", "en": "% of population"}),
    ("median_age", "median-age", "median_age__sex_all__age_all__variant_estimates", False, 1,
     {"fr": "Âge médian", "en": "Median age"},
     {"fr": "années", "en": "years"}),
    ("obesity", "share-of-adults-defined-as-obese",
     "obesity_among_adults__bmi__gt__30_kg_m2__crude_estimate__pct__sex_both_sexes__age_group_18plus__years_of_age",
     False, 0,
     {"fr": "Adultes obèses", "en": "Obese adults"},
     {"fr": "% des adultes", "en": "% of adults"}),
    ("maternal", "maternal-mortality", "mmr", True, 0,
     {"fr": "Mortalité maternelle", "en": "Maternal mortality"},
     {"fr": "pour 100 000 naissances", "en": "per 100,000 births"}),
    ("population", "population", "population_historical", True, 0,
     {"fr": "Population", "en": "Population"},
     {"fr": "habitants", "en": "people"}),
]


def fetch(url: str, name: str) -> str:
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / name
    if not path.exists():
        print(f"  downloading {name}")
        req = urllib.request.Request(url, headers={"User-Agent": "atlas-points-build/1.0"})
        with urllib.request.urlopen(req, timeout=120) as r:
            path.write_bytes(r.read())
    return path.read_text(encoding="utf-8")


def load_countries() -> dict:
    raw = json.loads(fetch(COUNTRIES_URL, "countries.json"))
    out = {}
    for c in raw:
        if not c.get("independent"):
            continue
        out[c["cca3"]] = {
            "iso2": c["cca2"],
            "fr": c["translations"]["fra"]["common"],
            "en": c["name"]["common"],
        }
    return out


def load_indicator(slug: str, column: str, valid_codes: set) -> tuple[int, dict]:
    text = fetch(OWID_URL.format(slug=slug), f"{slug}.csv")
    by_year: dict[int, dict] = {}
    for row in csv.DictReader(io.StringIO(text)):
        code = row.get("code") or ""
        value = row.get(column) or ""
        if code not in valid_codes or value == "":
            continue
        year = int(row["year"])
        if year > MAX_YEAR:
            continue
        by_year.setdefault(year, {})[code] = float(value)
    # most recent year with good coverage
    for year in sorted(by_year, reverse=True):
        if len(by_year[year]) >= MIN_COVERAGE:
            return year, by_year[year]
    raise SystemExit(f"No well-covered year for {slug}")


def drop_outliers(values: dict, log: bool) -> dict:
    """Remove extreme anomalies that would squash the rest of the chart."""
    tr = (lambda v: math.log10(v)) if log else (lambda v: v)
    xs = sorted(tr(v) for v in values.values())
    q1, q3 = xs[len(xs) // 4], xs[(3 * len(xs)) // 4]
    lo, hi = q1 - OUTLIER_IQR * (q3 - q1), q3 + OUTLIER_IQR * (q3 - q1)
    kept = {k: v for k, v in values.items() if lo <= tr(v) <= hi}
    dropped = sorted(set(values) - set(kept))
    if dropped:
        print(f"  outliers dropped: {', '.join(dropped)}")
    return kept


def main() -> None:
    print("Countries…")
    countries = load_countries()
    codes = set(countries) - EXCLUDE

    indicators = {}
    used_codes = set()
    for ind_id, slug, column, log, decimals, label, unit in INDICATORS:
        print(f"{ind_id}…")
        year, values = load_indicator(slug, column, codes)
        if log:  # a log axis cannot show zero or negative values
            values = {k: v for k, v in values.items() if v > 0}
        values = drop_outliers(values, log)
        indicators[ind_id] = {
            "label": label,
            "unit": unit,
            "log": log,
            "decimals": decimals,
            "year": year,
            "source": f"https://ourworldindata.org/grapher/{slug}",
            "values": {k: round(v, 4) for k, v in sorted(values.items())},
        }
        used_codes.update(values)
        print(f"  {year}: {len(values)} countries")

    out = {
        "countries": {k: countries[k] for k in sorted(used_codes)},
        "indicators": indicators,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()

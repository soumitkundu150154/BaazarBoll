import logging
from typing import Any

import httpx

from app.schemas.planning import OnlineReferenceItem, OnlineResearchSummary

logger = logging.getLogger("bazaarbol.online_lookup")

THEMEALDB_BASE = "https://www.themealdb.com/api/json/v1/1"


def _extract_mealdb_ingredients(meal: dict[str, Any]) -> list[str]:
    items: list[str] = []
    for idx in range(1, 21):
        ing = (meal.get(f"strIngredient{idx}") or "").strip()
        measure = (meal.get(f"strMeasure{idx}") or "").strip()
        if ing:
            items.append(f"{ing} ({measure})" if measure else ing)
    return items[:12]


def _to_reference_item(meal: dict[str, Any]) -> OnlineReferenceItem:
    instructions = (meal.get("strInstructions") or "").strip()
    excerpt = instructions[:180].rstrip() + ("..." if len(instructions) > 180 else "")
    url = (meal.get("strSource") or meal.get("strYoutube") or "").strip() or None
    return OnlineReferenceItem(
        source="TheMealDB",
        title=str(meal.get("strMeal") or "Unknown Recipe"),
        category=(meal.get("strCategory") or None),
        cuisine=(meal.get("strArea") or None),
        url=url,
        reference_ingredients=_extract_mealdb_ingredients(meal),
        instruction_excerpt=excerpt or None,
    )


class OnlineCulinaryLookupService:
    """Fetches real online culinary reference data from TheMealDB (no API key required)."""

    def lookup(
        self,
        *,
        dish_name: str | None,
        available_ingredients: list[str] | None = None,
    ) -> OnlineResearchSummary:
        queries: list[str] = []
        if dish_name and dish_name.strip():
            cleaned = dish_name.strip()
            queries.append(cleaned)
            # Also try last significant word (e.g., "Chicken Biryani" -> "biryani")
            parts = [p for p in cleaned.split() if len(p) > 2]
            if len(parts) > 1:
                queries.append(parts[-1])

        matched: list[OnlineReferenceItem] = []
        seen_titles: set[str] = set()

        try:
            with httpx.Client(timeout=4.5) as client:
                for q in queries:
                    if len(matched) >= 2:
                        break
                    resp = client.get(f"{THEMEALDB_BASE}/search.php", params={"s": q})
                    if resp.status_code == 200:
                        meals = resp.json().get("meals") or []
                        for meal in meals:
                            title = str(meal.get("strMeal") or "")
                            if title and title.lower() not in seen_titles:
                                seen_titles.add(title.lower())
                                matched.append(_to_reference_item(meal))
                                if len(matched) >= 2:
                                    break

                # Fallback ingredient search when dish name yielded nothing
                if not matched and available_ingredients:
                    for ing in available_ingredients[:2]:
                        resp = client.get(
                            f"{THEMEALDB_BASE}/filter.php",
                            params={"i": ing.strip()},
                        )
                        if resp.status_code == 200:
                            meals = resp.json().get("meals") or []
                            for meal in meals[:2]:
                                title = str(meal.get("strMeal") or "")
                                if title and title.lower() not in seen_titles:
                                    seen_titles.add(title.lower())
                                    matched.append(
                                        OnlineReferenceItem(
                                            source="TheMealDB",
                                            title=title,
                                        )
                                    )
                            if matched:
                                break
        except Exception as exc:
            logger.info("Online culinary lookup skipped due to error: %s", exc)
            return OnlineResearchSummary(
                checked=False,
                sources_checked=["TheMealDB"],
                matched_references=[],
                summary=(
                    "Online recipe lookup was unavailable during this request; "
                    "BazaarBol generated the plan using Groq AI culinary reasoning."
                ),
            )

        if matched:
            titles = ", ".join(ref.title for ref in matched)
            return OnlineResearchSummary(
                checked=True,
                sources_checked=["TheMealDB"],
                matched_references=matched,
                summary=(
                    f"Checked TheMealDB online recipe database and grounded planning "
                    f"with reference data from: {titles}."
                ),
            )

        return OnlineResearchSummary(
            checked=True,
            sources_checked=["TheMealDB"],
            matched_references=[],
            summary=(
                "Checked TheMealDB online recipe database; no exact recipe entry matched "
                "this regional/custom dish, so BazaarBol planned it directly via Groq AI."
            ),
        )

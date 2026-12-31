import type {FoodSimple} from "@/openapi"
import {foodMatchesText} from "./ingredient_input_utils.ts"

/**
 * search foods by singular and plural name, ignoring case and diacritics
 * foods starting with the text are listed first, otherwise results are sorted alphabetically
 * @param foods foods to search
 * @param text text to search for, matches every food if empty
 * @param limit maximum number of results
 */
export function searchFoods(foods: FoodSimple[], text: string, limit: number = 25): FoodSimple[] {
    return foods
        .filter(food => foodMatchesText(food, text))
        .map(food => ({food, startsWithText: foodMatchesText(food, text, true)}))
        .sort((a, b) => Number(b.startsWithText) - Number(a.startsWithText) || collator.compare(a.food.name, b.food.name))
        .slice(0, limit)
        .map(match => match.food)
}

/**
 * return a new list with the given food added or replaced if it is already part of the list
 */
export function upsertFood(foods: FoodSimple[], food: FoodSimple): FoodSimple[] {
    return [...foods.filter(f => f.id !== food.id), toFoodSimple(food)]
}

/**
 * load all foods page by page
 * @param fetchPage function loading the page with the given number (starting at 1)
 */
export async function fetchAllFoods(fetchPage: (page: number) => Promise<{ results: FoodSimple[], next?: string | null }>): Promise<FoodSimple[]> {
    // map because foods created or deleted while loading shift the pages
    const foods = new Map<number, FoodSimple>()
    let page = 1
    let hasNext = true
    while (hasNext) {
        const r = await fetchPage(page++)
        r.results.forEach(food => foods.set(food.id!, toFoodSimple(food)))
        hasNext = !!r.next
    }
    return Array.from(foods.values())
}

// reusing a collator is a lot faster than localeCompare
const collator = new Intl.Collator()

function toFoodSimple(food: FoodSimple): FoodSimple {
    return {id: food.id, name: food.name, pluralName: food.pluralName}
}

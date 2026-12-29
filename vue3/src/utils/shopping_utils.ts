import type {ShoppingListEntry} from "@/openapi"

/**
 * find all unchecked shopping list entries for the given food
 * includes entries that might currently be hidden from the user (postponed or on another shopping list)
 * @param entries entries to search
 * @param foodId id of the food to look for
 */
export function findOpenEntriesForFood(entries: Iterable<ShoppingListEntry>, foodId: number | undefined): ShoppingListEntry[] {
    if (foodId == undefined) {
        return []
    }
    return Array.from(entries).filter(e => !e.checked && e.food?.id === foodId)
}

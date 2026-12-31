import {test} from "node:test"
import assert from "node:assert/strict"
import type {FoodSimple} from "@/openapi"
import {fetchAllFoods, searchFoods, upsertFood} from "../food_cache_utils.ts"

const foods: FoodSimple[] = [
    {id: 1, name: 'Buttermilch'},
    {id: 2, name: 'Ei', pluralName: 'Eier'},
    {id: 3, name: 'Käse'},
    {id: 4, name: 'Milch'},
    {id: 5, name: 'Milchreis'},
]

function names(text: string, limit?: number) {
    return searchFoods(foods, text, limit).map(f => f.name)
}

test('finds foods containing the text, those starting with it first', () => {
    assert.deepEqual(names('milch'), ['Milch', 'Milchreis', 'Buttermilch'])
})

test('search ignores case and diacritics and includes plural names', () => {
    assert.deepEqual(names('KASE'), ['Käse'])
    assert.deepEqual(names('eier'), ['Ei'])
})

test('search without text returns foods alphabetically', () => {
    assert.deepEqual(searchFoods([...foods].reverse(), '').map(f => f.name), foods.map(f => f.name))
})

test('search limits results after sorting', () => {
    assert.deepEqual(names('milch', 1), ['Milch'])
})

test('search without match returns nothing', () => {
    assert.deepEqual(names('xyz'), [])
})

test('upsert adds new and replaces known foods without changing the given list', () => {
    const original = [...foods]
    assert.equal(upsertFood(foods, {id: 6, name: 'Salz'}).length, 6)
    const renamed = upsertFood(foods, {id: 4, name: 'Vollmilch'})
    assert.equal(renamed.length, 5)
    assert.equal(renamed.find(f => f.id === 4)?.name, 'Vollmilch')
    assert.deepEqual(foods, original)
})

test('upsert only keeps the fields required for suggestions', () => {
    const food = {id: 6, name: 'Salz', pluralName: null, supermarketCategory: {name: 'x'}} as FoodSimple
    assert.deepEqual(upsertFood([], food), [{id: 6, name: 'Salz', pluralName: null}])
})

test('fetches all pages', async () => {
    const pages = [[foods[0]!, foods[1]!], [foods[1]!, foods[2]!], [foods[3]!]]
    const requested: number[] = []
    const result = await fetchAllFoods(async page => {
        requested.push(page)
        return {results: pages[page - 1]!, next: page < pages.length ? 'url' : null}
    })
    assert.deepEqual(requested, [1, 2, 3])
    // a food created while loading shifts the pages, it must not show up twice
    assert.deepEqual(result.map(f => f.id), [1, 2, 3, 4])
})

import {test} from "node:test"
import assert from "node:assert/strict"
import type {ShoppingListEntry} from "@/openapi"
import {findOpenEntriesForFood} from "../shopping_utils.ts"

const flour = {id: 1, name: 'Flour'}
const milk = {id: 2, name: 'Milk'}

function entry(id: number, data: object) {
    return {id, amount: 1, unit: null, checked: false, shoppingLists: [], ...data} as unknown as ShoppingListEntry
}

function findIds(entries: ShoppingListEntry[], foodId: number | undefined) {
    return findOpenEntriesForFood(new Map(entries.map(e => [e.id!, e])).values(), foodId).map(e => e.id)
}

test('finds all unchecked entries of the food regardless of unit', () => {
    const entries = [entry(1, {food: flour}), entry(2, {food: flour, unit: {id: 1, name: 'g'}}), entry(3, {food: milk})]
    assert.deepEqual(findIds(entries, flour.id), [1, 2])
})

test('ignores checked entries', () => {
    assert.deepEqual(findIds([entry(1, {food: flour, checked: true}), entry(2, {food: flour})], flour.id), [2])
    assert.deepEqual(findIds([entry(1, {food: flour, checked: true})], flour.id), [])
})

test('includes postponed entries and entries on other shopping lists', () => {
    const entries = [entry(1, {food: flour, delayUntil: new Date('2999-01-01')}), entry(2, {food: flour, shoppingLists: [{id: 5, name: 'Market'}]})]
    assert.deepEqual(findIds(entries, flour.id), [1, 2])
})

test('finds nothing without entries or food', () => {
    assert.deepEqual(findIds([], flour.id), [])
    assert.deepEqual(findIds([entry(1, {food: flour}), entry(2, {food: null}), entry(3, {})], undefined), [])
    assert.deepEqual(findIds([entry(1, {food: null})], flour.id), [])
})

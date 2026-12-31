<template>
    <v-text-field :label="$t('Shopping_input_placeholder')" density="compact" @keyup.enter="addIngredient()" v-model="ingredientInput" :loading="props.loading" hide-detail
                  v-if="!useUserPreferenceStore().deviceSettings.shopping_input_autocomplete" s>
        <template #append>
            <v-btn
                density="comfortable"
                @click="addIngredient()"
                :icon="ingredientInputIcon"
                color="create"
            ></v-btn>
        </template>
    </v-text-field>

    <Multiselect
        v-if="useUserPreferenceStore().deviceSettings.shopping_input_autocomplete"
        :placeholder="$t('Shopping_input_placeholder')"
        class="material-multiselect "
        v-model="ingredientModelInput"
        :options="search"
        :on-create="createObject"
        create-option
        @select="selectObject"
        @search-change="(query: string | null) => searchText = query ?? ''"
        :search-filter="filterOption"
        valueProp="id"
        label="name"
        :delay="0"
        :searchable="true"
        :strict="false"
        :classes="{
                dropdown: 'multiselect-dropdown z-3000',
                containerActive: '',
            }"
    >
        <template #option="{option, search: enteredText}">
            <span>{{ option.__CREATE__ ? option.name : foodOptionLabel(option, enteredText ?? '', units, n => $n(n)) }}</span>
        </template>
    </Multiselect>

    <shopping-duplicate-dialog
        v-if="pendingEntries.length > 0"
        :key="pendingEntries[0].key"
        :entry="pendingEntries[0].entry"
        :existing-entries="pendingEntries[0].existingEntries"
        :model-value="true"
        @update:model-value="pendingEntries.shift()"
        @add="saveEntry(pendingEntries.shift()!.entry)"
    ></shopping-duplicate-dialog>
</template>

<script setup lang="ts">


import {PropType, ref} from "vue";
import {ApiApi, Food, FoodSimple,  ShoppingListEntry, ShoppingListRecipe, Unit} from "@/openapi";
import {useShoppingStore} from "@/stores/ShoppingStore";
import {useFoodCacheStore} from "@/stores/FoodCacheStore";
import {ErrorMessageType, useMessageStore} from "@/stores/MessageStore";
import Multiselect from "@vueform/multiselect";
import {useUserPreferenceStore} from "@/stores/UserPreferenceStore";
import {foodMatchesText, foodOptionLabel, resolveFoodInput, splitIngredientInput} from "@/utils/ingredient_input_utils";
import {searchFoods} from "@/utils/food_cache_utils";
import {onMounted} from "vue";
import {findOpenEntriesForFood} from "@/utils/shopping_utils";
import ShoppingDuplicateDialog from "@/components/dialogs/ShoppingDuplicateDialog.vue";

const props = defineProps({
    shoppingListRecipe: {type: {} as PropType<ShoppingListRecipe>, required: false},
    mealPlanId: {type: Number, required: false},
    loading: {type: Boolean, required: false},
})

const ingredientInput = ref('')
const ingredientInputIcon = ref('fa-solid fa-plus')

const ingredientModelInput = ref({} as Food)
const searchText = ref('')
// wait for the user to stop typing before searching on the server
const SERVER_SEARCH_DELAY_MS = 300

// known units, required to tell units and foods apart
const units = ref([] as Unit[])
let unitsRequest: Promise<void> | null = null

const loading = ref(false)

type PendingEntry = { key: number, entry: ShoppingListEntry, existingEntries: ShoppingListEntry[] }
// entries whose food is already on the list, waiting for the user to confirm or cancel (one at a time)
const pendingEntries = ref([] as PendingEntry[])
let pendingEntryKey = 0

onMounted(() => {
    if (useUserPreferenceStore().deviceSettings.shopping_input_autocomplete) {
        useFoodCacheStore().refresh()
        loadUnits()
    }
})

/**
 * add new ingredient from ingredient text input
 * asks for confirmation if the food is already on the shopping list
 */
function addIngredient(amount: number, unit: Unit | null, food: Food|FoodSimple | null) {
    let sle = {
        amount: amount > 0 ? amount : 1,
        unit: unit,
        food: food,
        shoppingLists: useShoppingStore().shoppingLists.filter(sl => useUserPreferenceStore().deviceSettings.shopping_selected_shopping_lists.includes(sl.id))
    } as ShoppingListEntry

    if (props.mealPlanId) {
        sle.mealplanId = props.mealPlanId
    }

    ingredientInput.value = ''

    const existingEntries = findOpenEntriesForFood(useShoppingStore().entries.values(), food?.id)
    if (existingEntries.length > 0) {
        loading.value = false
        pendingEntries.value.push({key: pendingEntryKey++, entry: sle, existingEntries: existingEntries})
    } else {
        saveEntry(sle)
    }
}

/**
 * save the given entry to the shopping list
 */
function saveEntry(entry: ShoppingListEntry) {
    loading.value = true
    useShoppingStore().createObject(entry, true).then(createdEntry => {
        if (createdEntry?.food) {
            useFoodCacheStore().addFood(createdEntry.food)
        } else if (!createdEntry) {
            // the food might have been deleted or merged since it was cached
            useFoodCacheStore().refresh(true)
        }
    }).finally(() => {
        loading.value = false
    })

    ingredientInputIcon.value = 'fa-solid fa-check'
    setTimeout(() => {
        ingredientInputIcon.value = 'fa-solid fa-plus'
    }, 1000)
}

function parseIngredient() {
    const api = new ApiApi()
    loading.value = true

    api.apiIngredientParserPostCreate({ingredientParserRequest: {ingredient: ingredientInput.value}}).then(r => {
        if (r.ingredient) {
            const unit = r.ingredient.unit
            if (unit && !units.value.some(u => u.id === unit.id)) {
                units.value.push(unit)
            }
            addIngredient(r.ingredient.amount, r.ingredient.unit, r.ingredient.food)
        }
    }).catch(err => {
        useMessageStore().addError(ErrorMessageType.CREATE_ERROR, err)
        loading.value = false
    })
}

// ----------- FUNCTIONS FOR TESTING MULTISELECT INPUT -------------

function createObject(object: any, select$: Multiselect) {
    ingredientInput.value = object['name']
    ingredientModelInput.value = {} as Food
    select$.close()
    select$.clearSearch()
    parseIngredient()
    return false
}

function selectObject(foodId: number, food: Food, select$: Multiselect) {
    //ingredientInput.value = food.name
    ingredientModelInput.value = {} as Food
    // the multiselect clears its search before emitting select but search-change is only emitted afterwards, so this is still the entered text
    const {amount, unit} = resolveFoodInput(food, searchText.value, units.value)
    addIngredient(amount ?? 1, unit, food)
    return false
}

/**
 * decide if an option is shown for the entered text, ignores amount and unit
 */
function filterOption(option: any, query: string) {
    return option.__CREATE__ || foodMatchesText(option, splitIngredientInput(query, units.value).food)
}

/**
 * load all units (once)
 */
function loadUnits() {
    if (!unitsRequest) {
        unitsRequest = fetchUnits().catch((err: any) => {
            unitsRequest = null
            useMessageStore().addError(ErrorMessageType.FETCH_ERROR, err)
        })
    }
    return unitsRequest
}

async function fetchUnits() {
    const api = new ApiApi()
    const loadedUnits = [] as Unit[]
    let page = 1
    let hasNext = true
    while (hasNext) {
        const r = await api.apiUnitList({page: page++, pageSize: 200})
        loadedUnits.push(...r.results)
        hasNext = !!r.next
    }
    units.value = loadedUnits
}

/**
 * search foods in the local cache, only asks the server if the cache is not loaded yet or does not contain a matching food
 * @param query text entered by the user
 */
async function search(query: string | null) {
    const text = query ?? ''

    // units are only needed if the text starts with a number or fraction
    if (/^\s*\p{N}/u.test(text)) {
        await loadUnits()
    }
    const foodText = splitIngredientInput(text, units.value).food

    const cachedFoods = useFoodCacheStore().foods
    if (cachedFoods) {
        const foods = searchFoods(cachedFoods, foodText)
        if (foods.length > 0 || foodText === '') {
            return foods
        }
    }

    return searchOnServer(text, foodText)
}

/**
 * performs the API request to search for the given food
 * @param text text entered by the user, the request is skipped if it changes in the meantime
 * @param foodText food to search for on the API
 */
async function searchOnServer(text: string, foodText: string): Promise<FoodSimple[]> {
    await new Promise(resolve => setTimeout(resolve, SERVER_SEARCH_DELAY_MS))
    if (text !== searchText.value) {
        return []
    }

    loading.value = true
    return new ApiApi().apiFoodList({query: foodText, simple: 'true', page: 1, pageSize: 25}).then(r => {
        return r.results
    }).catch((err: any) => {
        useMessageStore().addError(ErrorMessageType.FETCH_ERROR, err)
        return []
    }).finally(() => {
        loading.value = false
    })
}

</script>

<style src="@vueform/multiselect/themes/default.css"></style>
<!-- style can't be scoped (for whatever reason) -->
<style>
.material-multiselect {
    --ms-bg: rgba(210, 210, 210, 0.1);
    --ms-border-color: 0;
    --ms-border-color-active: 0;
    border-bottom: inset 1px rgba(50, 50, 50, 0.8);
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
}

.model-select--density-compact {
    --ms-line-height: 1.3;
}

.model-select--density-comfortable {
    --ms-line-height: 1.8;
}

.model-select--density-default {
    --ms-line-height: 2.3;
}


.multiselect-tag {
    background-color: #b98766 !important;
}

.z-3000 {
    z-index: 3000;
}
</style>

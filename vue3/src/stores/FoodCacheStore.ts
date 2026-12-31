import {acceptHMRUpdate, defineStore} from "pinia"
import {until, useStorage} from "@vueuse/core"
import {computed} from "vue"
import {ApiApi, FoodSimple} from "@/openapi"
import {useUserPreferenceStore} from "@/stores/UserPreferenceStore"
import {fetchAllFoods, upsertFood} from "@/utils/food_cache_utils"

const FOOD_CACHE_KEY = 'TANDOOR_FOOD_CACHE'
const MAX_AGE_MS = 5 * 60 * 1000

type FoodCache = { spaceId: number | null, updatedAt: number, foods: FoodSimple[] }

/**
 * names of all foods of the active space, kept in local storage to search them without waiting for the server
 */
export const useFoodCacheStore = defineStore('food_cache_store', () => {
    const cache = useStorage<FoodCache>(FOOD_CACHE_KEY, {spaceId: null, updatedAt: 0, foods: []}, localStorage, {shallow: true})

    /**
     * all foods of the active space or null if they have not been loaded yet
     */
    const foods = computed(() => {
        const spaceId = useUserPreferenceStore().activeSpace.id
        return spaceId != undefined && cache.value.spaceId === spaceId ? cache.value.foods : null
    })

    let refreshRequest: Promise<void> | null = null

    /**
     * reload foods from the server in the background
     * errors are only logged because searching falls back to the server or the previously cached foods
     * @param force reload even if the foods have been loaded recently
     */
    function refresh(force: boolean = false) {
        if (!refreshRequest) {
            refreshRequest = loadFoods(force).catch(err => {
                console.warn('could not refresh food cache', err)
            }).finally(() => {
                refreshRequest = null
            })
        }
        return refreshRequest
    }

    async function loadFoods(force: boolean) {
        // until then the active space might be outdated (it is restored from local storage), foods would be saved for the wrong space
        await until(() => useUserPreferenceStore().initCompleted).toBe(true)

        const spaceId = useUserPreferenceStore().activeSpace.id
        if (spaceId == undefined || (!force && foods.value && Date.now() - cache.value.updatedAt < MAX_AGE_MS)) {
            return
        }

        const api = new ApiApi()
        const loadedFoods = await fetchAllFoods(page => api.apiFoodList({simple: 'true', page: page, pageSize: 200}))
        if (useUserPreferenceStore().activeSpace.id === spaceId) {
            cache.value = {spaceId: spaceId, updatedAt: Date.now(), foods: loadedFoods}
        }
    }

    /**
     * add a food to the cache or update its name
     */
    function addFood(food: FoodSimple) {
        if (foods.value) {
            cache.value = {...cache.value, foods: upsertFood(foods.value, food)}
        }
    }

    return {foods, refresh, addFood}
})

// enable hot reload for store
if (import.meta.hot) {
    import.meta.hot.accept(acceptHMRUpdate(useFoodCacheStore, import.meta.hot))
}

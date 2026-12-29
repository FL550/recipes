<template>
    <v-dialog v-model="showDialog" max-width="500px" @after-enter="addButton?.$el.focus()">
        <v-card>
            <v-closable-card-title :title="$t('AlreadyInShopping', {food: props.entry.food?.name})" v-model="showDialog"></v-closable-card-title>

            <v-card-text class="pt-0 pr-4 pl-4">
                <v-list density="compact">
                    <v-list-item v-for="e in props.existingEntries" :key="e.id" border class="mt-1">
                        <v-list-item-title>
                            <b>
                                <span v-if="e.amount != 0">{{ $n(e.amount) }}&nbsp;</span>
                                <span v-if="e.unit">{{ e.unit.name }}&nbsp;</span>
                            </b>
                            <span v-if="e.food">{{ e.food.name }}</span>
                        </v-list-item-title>
                        <v-list-item-subtitle v-if="e.listRecipeData?.recipeData">
                            {{ e.listRecipeData.recipeData.name }}
                        </v-list-item-subtitle>
                        <v-list-item-subtitle v-if="isDelayed(e)" class="text-info font-weight-bold">
                            {{ $t('PostponedUntil') }} {{ DateTime.fromJSDate(e.delayUntil!).toLocaleString(DateTime.DATETIME_SHORT) }}
                        </v-list-item-subtitle>
                        <v-list-item-subtitle v-if="e.shoppingLists && e.shoppingLists.length > 0" class="text-info font-weight-bold">
                            <shopping-lists-bar :shopping-lists="e.shoppingLists"></shopping-lists-bar>
                        </v-list-item-subtitle>
                    </v-list-item>
                </v-list>

                <p class="mt-3">{{ $t('AlreadyInShoppingQuestion') }}</p>
            </v-card-text>
            <v-card-actions>
                <v-btn @click="showDialog = false">{{ $t('Cancel') }}</v-btn>
                <v-btn color="create" prepend-icon="$create" ref="addButton" @click="emit('add')">{{ $t('Add') }}</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script setup lang="ts">

import {ComponentPublicInstance, PropType, useTemplateRef} from "vue";
import {DateTime} from "luxon";
import {ShoppingListEntry} from "@/openapi";
import VClosableCardTitle from "@/components/dialogs/VClosableCardTitle.vue";
import ShoppingListsBar from "@/components/display/ShoppingListsBar.vue";
import {isDelayed} from "@/utils/logic_utils";

const emit = defineEmits(['add'])

const props = defineProps({
    entry: {type: Object as PropType<ShoppingListEntry>, required: true},
    existingEntries: {type: Array as PropType<ShoppingListEntry[]>, required: true},
})

const showDialog = defineModel<boolean>()

// focused once the dialog is open so adding can be confirmed with enter
const addButton = useTemplateRef<ComponentPublicInstance>('addButton')

</script>

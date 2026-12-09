<template>
  <section class="chat-contacts" aria-label="Eligible contacts">
    <header class="chat-contacts__header">
      <p>Only people you can contact at this school are listed.</p>
    </header>

    <form class="chat-contacts__search" role="search" @submit.prevent="$emit('search', search, 1)">
      <label class="sr-only" for="chat-contact-search">Search eligible contacts</label>
      <input
        id="chat-contact-search"
        v-model="search"
        type="search"
        maxlength="80"
        placeholder="Search by name"
        @input="$emit('search-input', search)"
      />
      <button type="submit">Search</button>
    </form>

    <p v-if="error" class="chat-contact-state chat-contact-state--error" role="alert">{{ error }}</p>
    <p v-else-if="loading && !contacts.length" class="chat-contact-state">Loading eligible contacts…</p>
    <p v-else-if="!contacts.length" class="chat-contact-state">No eligible contacts found.</p>

    <div v-else class="chat-contacts__items">
      <button
        v-for="contact in contacts"
        :key="contact.id"
        type="button"
        class="chat-contacts__item"
        @click="$emit('select', contact.id)"
      >
        <span class="chat-contacts__avatar" aria-hidden="true">{{ initials(contact.name) }}</span>
        <span><strong>{{ contact.name }}</strong><small>{{ roleLabel(contact.role) }}</small></span>
        <span aria-hidden="true" class="chat-contacts__arrow">›</span>
      </button>
    </div>

    <footer v-if="previous || next" class="chat-contacts__pages">
      <button type="button" :disabled="!previous || loading" @click="$emit('page', 'previous')">Previous</button>
      <span>{{ count }} eligible</span>
      <button type="button" :disabled="!next || loading" @click="$emit('page', 'next')">Next</button>
    </footer>
  </section>
</template>

<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  contacts: { type: Array, default: () => [] },
  count: { type: Number, default: 0 },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
  searchValue: { type: String, default: '' },
  previous: { type: String, default: null },
  next: { type: String, default: null },
})

defineEmits(['search', 'search-input', 'select', 'page'])
const search = ref(props.searchValue)
watch(() => props.searchValue, value => { search.value = value })

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?'
}

function roleLabel(role = '') {
  return role ? role.charAt(0).toUpperCase() + role.slice(1) : ''
}
</script>

<style scoped>
.chat-contacts { flex: 1; min-height: 0; overflow-y: auto; }
.chat-contacts__header { padding: 12px; }
.chat-contacts__header p { margin: 0; color: #64748b; font-size: .75rem; line-height: 1.5; }
.chat-contacts__search { display: flex; gap: 8px; padding: 0 12px 12px; }
.chat-contacts__search input { min-width: 0; flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; font-size: .8125rem; }
.chat-contacts__search input:focus { border-color: #2563eb; }
.chat-contacts__search button { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; color: #475569; background: white; font-size: .75rem; font-weight: 500; cursor: pointer; }
.chat-contacts__items { display: flex; flex-direction: column; }
.chat-contacts__item { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; border-top: 1px solid #f1f5f9; padding: 12px; text-align: left; background: white; cursor: pointer; }
.chat-contacts__item:hover { background: #f8fafc; }
.chat-contacts__avatar { display: grid; flex: 0 0 32px; height: 32px; place-items: center; border-radius: 50%; color: #475569; background: #f1f5f9; font-size: .6875rem; font-weight: 600; }
.chat-contacts__item > span:nth-child(2) { min-width: 0; overflow-wrap: anywhere; }
.chat-contacts__item strong, .chat-contacts__item small { display: block; }
.chat-contacts__item strong { color: #0f172a; font-size: .875rem; font-weight: 600; }
.chat-contacts__item small { margin-top: 3px; color: #64748b; font-size: .75rem; }
.chat-contacts__arrow { margin-left: auto; color: #64748b; font-size: 1.25rem; }
.chat-contacts__pages { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 12px; color: #64748b; font-size: .75rem; }
.chat-contacts__pages button { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; color: #475569; background: white; cursor: pointer; }
.chat-contacts__pages button:disabled { opacity: .5; cursor: default; }
.chat-contact-state { margin: 0; padding: 16px 12px; color: #64748b; font-size: .8125rem; line-height: 1.6; }
.chat-contact-state--error { color: #b91c1c; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
</style>

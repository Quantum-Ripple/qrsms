<template>
  <section class="chat-list" aria-label="Conversations">
    <header v-if="count" class="chat-list__header">
      <span class="chat-list__total">{{ count }} conversations</span>
    </header>

    <p v-if="error" class="chat-state chat-state--error" role="alert">{{ error }}</p>
    <p v-else-if="loading && !items.length" class="chat-state">Loading conversations…</p>
    <p v-else-if="!items.length" class="chat-state">No conversations yet. Choose an eligible contact to start one.</p>

    <div v-else class="chat-list__items">
      <button
        v-for="item in items"
        :key="item.thread_key"
        type="button"
        class="chat-list__item"
        :class="{ 'chat-list__item--active': Number(activePeerId) === Number(item.peer.id) }"
        :aria-pressed="Number(activePeerId) === Number(item.peer.id)"
        @click="$emit('select', item.peer.id)"
      >
        <span class="chat-list__avatar" aria-hidden="true">{{ initials(item.peer.name) }}</span>
        <span class="chat-list__copy">
          <span class="chat-list__title">{{ item.peer.name }} <small>{{ roleLabel(item.peer.role) }}</small></span>
          <span class="chat-list__preview">{{ item.last_message?.body }}</span>
        </span>
        <span v-if="item.unread_count" class="chat-list__badge" :aria-label="`${item.unread_count} unread`">
          {{ item.unread_count > 99 ? '99+' : item.unread_count }}
        </span>
      </button>
    </div>

    <footer v-if="previous || next" class="chat-list__pages">
      <button type="button" :disabled="!previous || loading" @click="$emit('page', 'previous')">Previous</button>
      <button type="button" :disabled="!next || loading" @click="$emit('page', 'next')">Next</button>
    </footer>
  </section>
</template>

<script setup>
defineProps({
  items: { type: Array, default: () => [] },
  activePeerId: { type: [Number, String], default: null },
  count: { type: Number, default: 0 },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
  previous: { type: String, default: null },
  next: { type: String, default: null },
})

defineEmits(['select', 'page'])

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?'
}

function roleLabel(role = '') {
  return role ? role.charAt(0).toUpperCase() + role.slice(1) : ''
}
</script>

<style scoped>
.chat-list { display: flex; min-width: 0; min-height: 0; flex: 1; flex-direction: column; overflow-y: auto; }
.chat-list__header { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
.chat-list__total { color: #64748b; font-size: .75rem; }
.chat-list__items { display: flex; flex-direction: column; }
.chat-list__item { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; border-bottom: 1px solid #f1f5f9; border-left: 3px solid transparent; padding: 12px 10px; text-align: left; background: white; cursor: pointer; }
.chat-list__item:hover { background: #f8fafc; }
.chat-list__item--active { border-left-color: #2563eb; background: #eff6ff; }
.chat-list__avatar { display: grid; flex: 0 0 32px; height: 32px; place-items: center; border-radius: 50%; color: #475569; background: #f1f5f9; font-size: .6875rem; font-weight: 600; }
.chat-list__copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 4px; }
.chat-list__title { overflow: hidden; color: #0f172a; font-size: .875rem; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.chat-list__title small { color: #64748b; font-size: .6875rem; font-weight: 400; }
.chat-list__preview { overflow: hidden; color: #64748b; font-size: .75rem; text-overflow: ellipsis; white-space: nowrap; }
.chat-list__badge { display: grid; flex-shrink: 0; min-width: 20px; height: 20px; place-items: center; border-radius: 4px; padding: 0 5px; color: white; background: #2563eb; font-size: .6875rem; font-weight: 600; }
.chat-list__pages { display: flex; justify-content: space-between; gap: 8px; padding: 12px; }
.chat-list__pages button { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; color: #475569; background: white; cursor: pointer; font-size: .75rem; }
.chat-list__pages button:disabled { opacity: .5; cursor: default; }
.chat-state { margin: 0; padding: 16px 12px; color: #64748b; font-size: .8125rem; line-height: 1.6; }
.chat-state--error { color: #b91c1c; }
</style>

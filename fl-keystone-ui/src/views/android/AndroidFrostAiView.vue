<template>
  <div data-testid="android-frost-ai-page" class="px-4 pt-3 pb-36 flex flex-col gap-3">
    <!-- Capability Greeting Card (Matches Stitch agent_control.png) -->
    <div v-if="messages.length === 0" class="flex flex-col gap-3">
      <div class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3">
        <div class="flex items-center gap-2">
          <span class="px-2.5 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] text-[11px] font-semibold inline-flex items-center gap-1">
            <span class="material-symbols-outlined text-[13px] text-[#81CFFF]">auto_awesome</span>
            <span>Frost AI</span>
          </span>
        </div>

        <div class="flex flex-col gap-1">
          <h2 class="text-[17px] font-bold text-[#DEE3E8]">Minecraft Expert &amp; Crash Diagnostics</h2>
          <p class="text-[13px] text-[#BDC8D1] leading-relaxed">
            Ask anything about Fabric/Forge mods, FPS optimization on Android, shaders, or paste your crash log for instant repair steps.
          </p>
        </div>

        <!-- 3 Capability Rows -->
        <div class="grid grid-cols-1 gap-2">
          <div class="rounded-lg bg-[#252B2F] px-3 py-2.5 flex items-center gap-3">
            <span class="material-symbols-outlined text-[20px] text-[#81CFFF]">extension</span>
            <div>
              <div class="text-[13px] font-semibold text-[#DEE3E8]">Mods &amp; Loaders</div>
              <div class="text-[11px] text-[#BDC8D1]">Fabric, NeoForge, Forge &amp; Quilt compatibility</div>
            </div>
          </div>
          <div class="rounded-lg bg-[#252B2F] px-3 py-2.5 flex items-center gap-3">
            <span class="material-symbols-outlined text-[20px] text-[#34D399]">speed</span>
            <div>
              <div class="text-[13px] font-semibold text-[#DEE3E8]">FPS &amp; Mobile Tuning</div>
              <div class="text-[11px] text-[#BDC8D1]">Sodium, Lithium &amp; memory allocation advice</div>
            </div>
          </div>
          <div class="rounded-lg bg-[#252B2F] px-3 py-2.5 flex items-center gap-3">
            <span class="material-symbols-outlined text-[20px] text-[#FFB95A]">bug_report</span>
            <div>
              <div class="text-[13px] font-semibold text-[#DEE3E8]">Crash Log Repair</div>
              <div class="text-[11px] text-[#BDC8D1]">Decode Exit Code 1 &amp; missing dependency errors</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Quick Prompt Chips -->
      <div class="flex flex-wrap gap-2">
        <button
          v-for="prompt in quickPrompts"
          :key="prompt"
          type="button"
          class="px-3.5 py-2 rounded-full bg-[#252B2F] border border-[#3E4850] text-[12px] font-medium text-[#C6E7FF] active:bg-[#244D65]"
          @click="sendQuickPrompt(prompt)"
        >
          {{ prompt }}
        </button>
      </div>
    </div>

    <!-- Live Chat Transcript -->
    <div v-else ref="scrollBox" class="flex flex-col gap-3">
      <div
        v-for="msg in messages"
        :key="msg.id"
        class="flex flex-col"
        :class="msg.role === 'user' ? 'items-end' : 'items-start'"
      >
        <div
          class="max-w-[88%] rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap break-words"
          :class="msg.role === 'user'
            ? 'bg-[#244D65] text-[#C6E7FF] rounded-br-sm'
            : (msg.isError
              ? 'bg-[#171C20] border border-[#EF4444]/60 text-[#FCA5A5] rounded-bl-sm'
              : 'bg-[#171C20] border border-[#3E4850] text-[#DEE3E8] rounded-bl-sm')"
        >
          <div v-if="msg.role === 'assistant'" class="flex items-center gap-1.5 mb-1 text-[11px] font-semibold text-[#81CFFF]">
            <span class="material-symbols-outlined text-[14px]">auto_awesome</span>
            <span>Frost AI</span>
          </div>
          <span>{{ msg.content || (generating ? 'Thinking...' : '') }}</span>
        </div>
      </div>
    </div>

    <!-- Fixed Composer Above Bottom Nav -->
    <div class="fixed bottom-16 inset-x-0 z-20 max-w-lg mx-auto bg-[#090F13]/95 border-t border-[#3E4850] px-3 py-2">
      <form class="flex items-end gap-2" @submit.prevent="submitMessage">
        <textarea
          v-model="draft"
          data-testid="android-ai-input"
          rows="1"
          placeholder="Ask Frost AI or paste a crash log..."
          class="flex-1 min-h-11 max-h-28 rounded-xl bg-[#171C20] border border-[#3E4850] px-3.5 py-2.5 text-[14px] text-[#DEE3E8] placeholder-[#87929B] resize-none focus:outline-none focus:border-[#29B6F6]"
          @keydown.enter.exact.prevent="submitMessage"
        />
        <button
          v-if="generating"
          type="button"
          data-testid="android-ai-stop-btn"
          class="w-11 h-11 rounded-full bg-[#EF4444] text-white inline-flex items-center justify-center flex-shrink-0"
          aria-label="Stop generation"
          @click="abort"
        >
          <span class="material-symbols-outlined text-[20px]">stop</span>
        </button>
        <button
          v-else
          type="submit"
          data-testid="android-ai-send-btn"
          :disabled="!draft.trim()"
          class="w-11 h-11 rounded-full bg-[#29B6F6] text-[#002436] inline-flex items-center justify-center flex-shrink-0 disabled:opacity-45"
          aria-label="Send message"
        >
          <span class="material-symbols-outlined text-[20px]">send</span>
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useFrostChat } from '@/composables/frostChat'
import { useAndroidShellState } from '@/composables/androidShellState'

const { messages, generating, sendMessage, abort, clearHistory } = useFrostChat()
const { newChatNonce } = useAndroidShellState()

const draft = ref('')
const scrollBox = ref<HTMLElement | null>(null)

const quickPrompts = [
  'Best Fabric FPS mods for 1.21.4?',
  'Fix Exit Code 1 crash',
  'How to setup Iris shaders?',
  'Why is Java 21 needed?',
]

watch(newChatNonce, () => {
  clearHistory()
  draft.value = ''
})

watch(
  () => messages.value.length,
  async () => {
    await nextTick()
    scrollBox.value?.lastElementChild?.scrollIntoView({ behavior: 'auto', block: 'end' })
  },
)

function sendQuickPrompt(prompt: string) {
  void sendMessage(prompt)
}

function submitMessage() {
  const text = draft.value.trim()
  if (!text || generating.value) return
  draft.value = ''
  void sendMessage(text)
}
</script>

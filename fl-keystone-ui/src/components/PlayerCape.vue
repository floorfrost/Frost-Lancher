<template>
  <div
    class="rounded-xl"
    style="overflow: hidden"
    :style="{
      'max-width': '80px',
      'max-height': '128px',
      'min-height': '128px',
      'min-width': '80px',
      width: '80px',
      height: '128px',
    }"
  >
    <img
      ref="image"
      :src="src || steve"
      style="image-rendering: pixelated; border-radius: 0"
      :style="style"
      @load="onload"
    />
  </div>
</template>

<script lang="ts">
import { defineComponent, reactive, ref, toRefs, computed, Ref, type CSSProperties } from 'vue'
import steve from '@/assets/steve_skin.png'
import { computeCapePreviewStyle } from '@/composables/animatedCape'

export default defineComponent({
  props: {
    src: {
      type: String,
      default: steve,
    },
  },
  setup() {
    const data = reactive({
      steve,
      textureWidth: 0,
      textureHeight: 0,
    })
    const image: Ref<any> = ref(null)

    const style = computed<CSSProperties>(() =>
      computeCapePreviewStyle(data.textureWidth, data.textureHeight),
    )

    function onload() {
      const el = image.value
      if (!el) return
      data.textureWidth = el.naturalWidth
      data.textureHeight = el.naturalHeight
    }
    return {
      ...toRefs(data),
      style,
      image,
      onload,
    }
  },
})
</script>

<style></style>

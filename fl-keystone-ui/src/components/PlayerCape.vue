<template>
  <div
    class="rounded-xl"
    style="overflow: hidden"
    :style="{
      'max-width': `${80}px`,
      'max-height': `${120}px`,
      'min-height': `${120}px`,
      'min-width': `${80}px`,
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

export default defineComponent({
  props: {
    src: {
      type: String,
      default: steve,
    },
  },
  setup(props) {
    const data = reactive({
      steve,
      textureWidth: 0,
      textureHeight: 0,
    })
    const image: Ref<any> = ref(null)

    const style = computed<CSSProperties>(() => {
      if (data.textureWidth > 0 && data.textureHeight > 0) {
        const isStandardRatio =
          data.textureWidth === 2 * data.textureHeight ||
          data.textureWidth * 17 === data.textureHeight * 22 ||
          data.textureWidth * 11 === data.textureHeight * 23
        if (!isStandardRatio) {
          return {
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }
        }
        const scale = 8 * (64 / data.textureWidth)
        const offset = -(data.textureWidth / 64)
        return {
          transformOrigin: '0 0',
          transform: `scale(${scale}) translate(${offset}px, ${offset}px)`,
        }
      }
      return {
        transformOrigin: '0 0',
        transform: 'scale(8) translate(-1px, -1px)',
      }
    })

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

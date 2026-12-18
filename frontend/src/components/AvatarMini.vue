<script setup>
// Avatar redondo só de exibição (foto do perfil, figurinha ou inicial sobre o degradê da cor escolhida). `tamanho` em px.
import { computed } from 'vue';
import { perfil, gradienteAvatar, figurinhaDe } from '../services/perfil.js';
const fig = computed(() => (perfil.foto ? null : figurinhaDe(perfil.figurinha)));
defineProps({ inicial: { type: String, default: 'A' }, tamanho: { type: Number, default: 40 } });
</script>

<template>
  <span class="avatar-mini" :style="{ width: tamanho + 'px', height: tamanho + 'px', fontSize: Math.round(tamanho * 0.42) + 'px', background: perfil.foto ? 'var(--cor-fundo-elevado)' : gradienteAvatar(perfil.cor) }" aria-hidden="true">
    <img v-if="perfil.foto" :src="perfil.foto" alt="" />
    <component :is="fig.icone" v-else-if="fig" :size="Math.round(tamanho * 0.56)" :stroke-width="1.8" />
    <template v-else>{{ inicial }}</template>
  </span>
</template>

<style scoped>
.avatar-mini { display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; flex-shrink: 0; overflow: hidden; color: var(--cor-sobre-cor); font-family: var(--fonte-display); font-weight: 700; line-height: 1; }
.avatar-mini img { width: 100%; height: 100%; object-fit: cover; }
</style>

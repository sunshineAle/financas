<script setup>
// Barra de menu flutuante do tablet e do PC: os seis itens do menu lateral, com o "+ Adicionar" no meio.
// Ao rolar para baixo ela encolhe (só ícones); ao rolar para cima, passar o mouse ou focar pelo teclado, os nomes voltam.
// Nunca some: no PC a navegação precisa estar sempre à vista.
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import MenuAdicionarWeb from './MenuAdicionarWeb.vue';
import { MENU_LATERAL } from '../config/menu.js';

defineProps({ itemAtivo: { type: Function, required: true } });
const route = useRoute();
const metade = Math.ceil(MENU_LATERAL.length / 2);
const lados = computed(() => [MENU_LATERAL.slice(0, metade), MENU_LATERAL.slice(metade)]);

const compacta = ref(false);
let ultimoY = 0;
function aoRolar() {
  const y = window.scrollY;
  if (Math.abs(y - ultimoY) < 8) return;
  compacta.value = y > ultimoY && y > 120;
  ultimoY = y;
}
watch(() => route.fullPath, () => { compacta.value = false; ultimoY = window.scrollY; });
onMounted(() => window.addEventListener('scroll', aoRolar, { passive: true }));
onUnmounted(() => window.removeEventListener('scroll', aoRolar));
</script>

<template>
  <nav class="flutuante" :class="{ compacta }" aria-label="Navegação principal" data-barra-flutuante>
    <template v-for="(lado, i) in lados" :key="i">
      <MenuAdicionarWeb v-if="i === 1" flutuante />
      <router-link v-for="item in lado" :key="item.rota" :to="item.rota" class="item" :class="{ ativo: itemAtivo(item) }"
        :title="item.dica || null" :aria-label="item.rotulo" :aria-current="itemAtivo(item) ? 'page' : null">
        <component :is="item.icone" :size="21" :stroke-width="1.8" />
        <span class="nome">{{ item.rotulo }}</span>
      </router-link>
    </template>
  </nav>
</template>

<style scoped>
.flutuante {
  position: fixed; z-index: 30; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%);
  display: flex; align-items: center; gap: 4px; padding: 7px; border-radius: 24px; max-width: calc(100vw - 24px);
  background: color-mix(in srgb, var(--cor-fundo-elevado) 90%, transparent);
  -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);
  border: 1px solid var(--cor-borda);
  box-shadow: 0 18px 44px -14px rgb(0 0 0 / 0.5), 0 2px 8px -2px rgb(0 0 0 / 0.18);
}
.item {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  width: 96px; min-height: 52px; border-radius: 17px; color: var(--cor-texto-suave); text-decoration: none;
  font: 600 11.5px/1.2 var(--fonte-texto); white-space: nowrap;
  transition: background var(--anim-rapida) ease, color var(--anim-rapida) ease, width var(--anim-padrao) var(--anim-curva), min-height var(--anim-padrao) var(--anim-curva);
}
.nome { max-height: 18px; padding-top: 4px; overflow: hidden; transition: max-height var(--anim-padrao) var(--anim-curva), padding var(--anim-padrao) var(--anim-curva), opacity var(--anim-rapida) ease; }
.item:hover { background: var(--cor-realce); color: var(--cor-texto); }
.item:focus-visible { outline: 2px solid var(--cor-primaria); outline-offset: 2px; }
.item.ativo { color: #fff; background: linear-gradient(135deg, var(--cor-primaria), var(--cor-violeta)); }
/* Encolhida: só ícones, enquanto a pessoa lê a página */
.flutuante.compacta:not(:hover):not(:has(:focus-visible)) .item { width: 52px; min-height: 44px; }
.flutuante.compacta:not(:hover):not(:has(:focus-visible)) .nome { max-height: 0; padding-top: 0; opacity: 0; }
@media (max-width: 860px) { .item { width: 88px; } }
@media (prefers-reduced-motion: reduce) { .item, .nome { transition: none; } }
html[data-reduzir-movimento='1'] .item, html[data-reduzir-movimento='1'] .nome { transition: none; }
</style>

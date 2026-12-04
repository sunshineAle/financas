<script setup>
// Pop-up de avisos, sempre no ALTO da tela (não sobe da base como as outras folhas).
//  - Celular: abre por cima do menu Mais (foto com aviso, ou o botão "Avisos" no topo do Mais).
//  - PC/web: abre por cima do painel flutuante da foto, no mesmo canto.
// Tocar num aviso faz a ação dele; tocar fora, no X ou Esc fecha e revela o menu que está atrás.
import { computed, watch, nextTick, onUnmounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { X, CalendarClock, TriangleAlert, Info, Bell } from 'lucide-vue-next';
import { visiveis, dispensarAviso, popupAvisos } from '../services/notificacoes.js';
import { ocultar, MASCARA } from '../services/privacidade.js';
import { ehCelular } from '../services/layout.js';

const emit = defineEmits(['abrir']);
const route = useRoute();
const qtd = computed(() => visiveis.value.length);
const ICONE = { saida: TriangleAlert, alerta: CalendarClock, info: Info };
const VALOR = /[-−]?\s?R\$\s?[-−]?[\d.]+(,\d{2})?/g;
const semValor = (t) => (ocultar.value ? String(t || '').replace(VALOR, MASCARA) : t);

function fechar() { popupAvisos.value = false; }
function abrirAviso(a) { fechar(); emit('abrir', a); }

// Sem avisos, não há pop-up; mudar de página fecha.
watch(qtd, (n) => { if (!n) fechar(); });
watch(() => route.fullPath, fechar);

const caixa = ref(null);
let anterior = null;
function aoTeclar(e) { if (e.key === 'Escape') { e.stopImmediatePropagation(); fechar(); } }
watch(popupAvisos, async (v) => {
  if (v) {
    anterior = document.activeElement;
    window.addEventListener('keydown', aoTeclar, true);
    await nextTick();
    caixa.value?.querySelector('.aviso')?.focus({ preventScroll: true });
  } else {
    window.removeEventListener('keydown', aoTeclar, true);
    if (anterior && anterior.isConnected && anterior.focus) anterior.focus({ preventScroll: true });
    anterior = null;
  }
});
onUnmounted(() => window.removeEventListener('keydown', aoTeclar, true));
</script>

<template>
  <Teleport to="body">
    <transition name="pop-avisos">
      <div v-if="popupAvisos && qtd" class="fundo-avisos" :class="{ celular: ehCelular }" data-popup-avisos-fundo @pointerdown.self="fechar">
        <section ref="caixa" class="caixa-avisos" role="dialog" aria-modal="true" aria-labelledby="titulo-avisos" data-popup-avisos>
          <header class="cab">
            <span class="sino"><Bell :size="17" :stroke-width="2" aria-hidden="true" /></span>
            <h2 id="titulo-avisos">Avisos <span class="qtd">{{ qtd }}</span></h2>
            <button type="button" class="fechar" aria-label="Fechar avisos" data-fechar-avisos @click="fechar"><X :size="18" :stroke-width="2" /></button>
          </header>
          <ul class="avisos">
            <li v-for="a in visiveis" :key="a.id" :class="a.tom">
              <button type="button" class="aviso" @click="abrirAviso(a)">
                <span class="ic"><component :is="ICONE[a.tom] || Info" :size="17" :stroke-width="1.9" /></span>
                <span class="tx"><b>{{ semValor(a.titulo) }}</b><small>{{ semValor(a.detalhe) }}</small></span>
              </button>
              <button type="button" class="dispensar" :aria-label="`Dispensar: ${a.titulo}`" @click="dispensarAviso(a.id)"><X :size="14" :stroke-width="2" /></button>
            </li>
          </ul>
          <p class="dica">Toque fora para ver o menu.</p>
        </section>
      </div>
    </transition>
  </Teleport>
</template>

<style scoped>
.fundo-avisos { position: fixed; inset: 0; z-index: 1000; background: rgba(8, 6, 20, 0.42); }
/* PC: no mesmo canto do painel da foto, por cima dele */
.caixa-avisos { position: absolute; top: 60px; right: 14px; width: min(360px, calc(100vw - 28px)); max-height: calc(100vh - 80px); display: flex; flex-direction: column; overflow: hidden;
  background: var(--cor-fundo-elevado); color: var(--cor-texto); font-family: var(--fonte-texto);
  border: 1px solid var(--cor-borda); border-radius: 20px; box-shadow: 0 28px 70px -20px rgba(0, 0, 0, 0.65); transform-origin: top right; }
/* Celular: logo abaixo do topo, de lado a lado */
.celular .caixa-avisos { top: calc(var(--altura-faixa-previa, 0px) + env(safe-area-inset-top, 0px) + 60px); left: 12px; right: 12px; width: auto; max-height: calc(100dvh - var(--altura-faixa-previa, 0px) - env(safe-area-inset-top, 0px) - 84px); transform-origin: top center; }
.cab { display: flex; align-items: center; gap: 10px; padding: 14px 10px 10px 16px; border-bottom: 1px solid var(--cor-borda); }
.sino { width: 32px; height: 32px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; color: #fff; background: linear-gradient(135deg, #5e18d8, #1597a8); flex: none; }
h2 { flex: 1; margin: 0; font-family: var(--fonte-display); font-size: 17px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
.qtd { min-width: 22px; height: 22px; padding: 0 6px; border-radius: 99px; display: inline-flex; align-items: center; justify-content: center; font: 700 12px var(--fonte-texto); background: var(--cor-realce); color: var(--cor-texto); }
ul { list-style: none; margin: 0; padding: 8px; display: flex; flex-direction: column; gap: 2px; overflow-y: auto; overscroll-behavior: contain; }
li { display: flex; align-items: center; border-radius: 12px; }
li:hover { background: var(--cor-realce); }
.aviso { flex: 1; min-width: 0; min-height: 56px; display: flex; align-items: center; gap: 12px; padding: 6px 6px 6px 8px; background: none; border: none; border-radius: 12px; text-align: left; color: var(--cor-texto); font-family: var(--fonte-texto); cursor: pointer; }
.ic { width: 34px; height: 34px; border-radius: 11px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; background: var(--cor-realce); color: var(--cor-texto-suave); }
li.saida .ic { background: var(--cor-saida-fundo); color: var(--cor-saida); }
li.alerta .ic { background: color-mix(in srgb, var(--cor-alerta) 18%, transparent); color: var(--cor-alerta); }
li.info .ic { background: var(--cor-entrada-fundo); color: var(--cor-primaria); }
.tx { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.tx b { font-size: 14px; font-weight: 600; }
.tx small { font-size: 12.5px; color: var(--cor-texto-suave); }
.dispensar, .fechar { width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; border: none; background: none; color: var(--cor-texto-suave); cursor: pointer; flex-shrink: 0; }
.dispensar:hover, .fechar:hover { background: var(--cor-realce); color: var(--cor-texto); }
.dica { margin: 0; padding: 8px 16px 12px; font-size: 12px; color: var(--cor-texto-suave); text-align: center; border-top: 1px solid var(--cor-borda); }
button:focus-visible { outline: 2px solid var(--cor-primaria); outline-offset: 2px; }
.pop-avisos-enter-active, .pop-avisos-leave-active { transition: opacity var(--anim-padrao, 220ms) ease; }
.pop-avisos-enter-active .caixa-avisos, .pop-avisos-leave-active .caixa-avisos { transition: transform var(--anim-padrao, 220ms) var(--anim-curva, ease), opacity var(--anim-padrao, 220ms) ease; }
.pop-avisos-enter-from, .pop-avisos-leave-to { opacity: 0; }
.pop-avisos-enter-from .caixa-avisos, .pop-avisos-leave-to .caixa-avisos { transform: translateY(-12px) scale(0.97); }
</style>

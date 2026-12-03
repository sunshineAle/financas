<script setup>
import { computed } from 'vue';
// Marca Dagda Capital (anotação 32): esfera de vidro Violeta→Petróleo com ARCOS finos que não se fecham (mesma técnica do orbe do
// Início: conic-gradient com pontas transparentes, recortado em anel). Os arcos giram no sentido horário; a transição de cores dentro
// da esfera gira no anti-horário; o texto fica parado, com um reflexo de luz suave passando pelas letras. Escala pelo contêiner (cqw):
// ocupa 100% da largura do pai e mantém 1:1. Movimento reduzido = tudo parado.
//   <MarcaDagda completa />  (o pai define a largura, ex.: min(72vw, 42vh, 360px))   |   <MarcaDagda :tamanho="36" />  só o "D"
const arcoGrad = (ini, comp, c1, c2) => `conic-gradient(from ${ini}deg, color-mix(in srgb, ${c1} 0%, transparent) 0deg, ${c1} ${comp * 0.3}deg, ${c2} ${comp * 0.7}deg, color-mix(in srgb, ${c2} 0%, transparent) ${comp}deg, transparent ${comp}deg 360deg)`;
const ARCOS = [arcoGrad(-30, 135, '#9b6bff', '#6f8cf2'), arcoGrad(150, 135, '#3fb4e6', '#22c5dd')];
// Anotação 111: na entrada, a mesma esfera pode mostrar a saudação e o apelido no lugar de "Dagda / CAPITAL"
// (`saudacao` + `nome`). Desenho, vidro e movimentos não mudam; o apelido diminui conforme o tamanho.
const props = defineProps({ completa: { type: Boolean, default: false }, tamanho: { type: Number, default: 0 }, saudacao: { type: String, default: '' }, nome: { type: String, default: '' } });
const tamNome = computed(() => ({ fontSize: `min(17cqw, ${Math.round(92 / Math.max(1, props.nome.length * 0.58))}cqw)` }));
</script>

<template>
  <span class="marca" :class="{ completa }" :style="tamanho ? { width: tamanho + 'px' } : null" role="img" :aria-label="nome ? `Dagda Capital. ${saudacao}, ${nome}` : 'Dagda Capital'">
    <div class="giro-arcos" aria-hidden="true"><span v-for="(g, i) in ARCOS" :key="i" class="arco" :style="{ backgroundImage: g }"></span></div>
    <span class="esfera" aria-hidden="true">
      <span class="cores"></span>
      <span class="vidro"></span>
      <span v-if="nome" class="nome pessoal"><i>{{ saudacao }}</i><b :style="tamNome">{{ nome }}</b></span>
      <span v-else class="nome" :class="{ 'so-d': !completa }"><b>{{ completa ? 'Dagda' : 'D' }}</b><i v-if="completa">CAPITAL</i></span>
    </span>
  </span>
</template>

<style scoped>
@property --marca-ang { syntax: '<angle>'; inherits: false; initial-value: 135deg; }
.marca { position: relative; display: block; width: 100%; aspect-ratio: 1; max-width: 100%; flex: none; container-type: inline-size; margin-inline: auto; }
.giro-arcos { position: absolute; inset: 0; transform-origin: 50% 50%; animation: marca-horario 36s linear infinite; }
.arco { position: absolute; inset: 0; border-radius: 50%; -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - max(1.5px, 0.8cqw)), #000 calc(100% - max(1.5px, 0.8cqw) + 0.5px)); mask: radial-gradient(farthest-side, transparent calc(100% - max(1.5px, 0.8cqw)), #000 calc(100% - max(1.5px, 0.8cqw) + 0.5px)); }
.esfera { position: absolute; inset: 6.2%; border-radius: 50%; display: grid; place-items: center; overflow: hidden;
  box-shadow: 0 6cqw 9cqw -3cqw rgba(48, 14, 120, 0.38), 0 1.2cqw 3cqw rgba(48, 14, 120, 0.22); animation: marca-forma 1.6s cubic-bezier(.2, .7, .2, 1) both; }
.cores { position: absolute; inset: 0; background: linear-gradient(var(--marca-ang), #7a3cf0 0%, #4a12b0 30%, #1f4a90 62%, #0f6275 100%); animation: marca-anti 22s linear infinite; }
/* vidro: brilho especular sutil (alto-esquerda), reflexo menor (baixo-direita), sombra interna embaixo e clareamento na base */
.vidro { position: absolute; inset: 0; border-radius: 50%; pointer-events: none;
  background:
    radial-gradient(ellipse 34% 22% at 30% 15%, rgba(255, 255, 255, 0.2), transparent 70%),
    radial-gradient(ellipse 16% 10% at 76% 86%, rgba(255, 255, 255, 0.13), transparent 70%),
    radial-gradient(ellipse 80% 40% at 50% 112%, rgba(170, 235, 245, 0.22), transparent 70%);
  box-shadow: inset 0 -3cqw 6cqw rgba(255, 255, 255, 0.1), inset 0 1.2cqw 3cqw rgba(255, 255, 255, 0.08); }
.vidro::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: linear-gradient(115deg, transparent 38%, rgba(255, 255, 255, 0.12) 50%, transparent 62%); background-size: 260% 100%; background-position: 130% 0; animation: marca-desliza 2.4s ease-out 0.9s 1 forwards; }
.nome { position: relative; display: grid; justify-items: center; line-height: 1; font-family: Optima, Candara, 'Segoe UI', 'Palatino Linotype', Georgia, serif; }
.nome b, .nome i { color: transparent; background-image: linear-gradient(105deg, rgba(255, 255, 255, 0.9) 35%, #fff 46%, #e3f8ff 50%, #fff 54%, rgba(255, 255, 255, 0.9) 65%); background-size: 320% 100%; -webkit-background-clip: text; background-clip: text; animation: marca-reflexo 9s ease-in-out infinite; }
.nome b { font-weight: 500; font-size: 20cqw; letter-spacing: 0.01em; }
.nome i { font-style: normal; font-size: 5.8cqw; letter-spacing: 0.32em; margin: 3cqw -0.32em 0 0; }
.nome.so-d b { font-size: 50cqw; }
.nome.pessoal { max-width: 78cqw; }
.nome.pessoal i { order: -1; font-size: 6.4cqw; letter-spacing: 0.04em; margin: 0 0 2.6cqw; }
.nome.pessoal b { max-width: 78cqw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-bottom: 0.08em; }
@keyframes marca-horario { to { transform: rotate(360deg); } }
@keyframes marca-anti { 0% { --marca-ang: 495deg; } 100% { --marca-ang: 135deg; } }
@keyframes marca-reflexo { 0%, 12% { background-position: 100% 0; } 55%, 100% { background-position: 0 0; } }
@keyframes marca-forma { from { opacity: 0; transform: scale(0.82); filter: blur(6px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes marca-desliza { to { background-position: -30% 0; } }
/* Movimento reduzido do aparelho para a esfera, a não ser que a pessoa tenha escolhido Animações › Ligadas no app
   (data-reduzir-movimento='0'), como já faz o orbe do Início. Sem :global(): ele descartava a parte da esfera. */
@media (prefers-reduced-motion: reduce) { html:not([data-reduzir-movimento='0']) .giro-arcos, html:not([data-reduzir-movimento='0']) .cores, html:not([data-reduzir-movimento='0']) .nome b, html:not([data-reduzir-movimento='0']) .nome i, html:not([data-reduzir-movimento='0']) .esfera, html:not([data-reduzir-movimento='0']) .vidro::after { animation: none !important; } html:not([data-reduzir-movimento='0']) .nome b, html:not([data-reduzir-movimento='0']) .nome i { background-position: 50% 0; } }
html[data-reduzir-movimento='1'] .giro-arcos, html[data-reduzir-movimento='1'] .cores, html[data-reduzir-movimento='1'] .nome b, html[data-reduzir-movimento='1'] .nome i, html[data-reduzir-movimento='1'] .esfera, html[data-reduzir-movimento='1'] .vidro::after { animation: none !important; }
</style>

<script setup>
// "Em conta hoje" (anotação 117.2): a soma dos saldos das contas, logo abaixo do Saldo do mês (Início e Transações).
// É o mesmo número do "Total em contas". Posição de hoje: não muda com o mês escolhido nem entra no Saldo do mês.
import { useRouter } from 'vue-router';
import Valor from './Valor.vue';
import AjudaSecao from './AjudaSecao.vue';

defineProps({ valor: { type: Number, default: 0 } });
const router = useRouter();
</script>

<template>
  <span class="em-conta" data-em-conta-hoje>
    <button type="button" class="em-conta-botao" @click="router.push('/contas')">
      <span>Em conta hoje</span><b class="numero-tabular" :class="{ neg: valor < 0 }"><Valor :valor="valor" /></b>
    </button>
    <AjudaSecao secao="saldo.emConta" />
  </span>
</template>

<style scoped>
.em-conta { display: inline-flex; align-items: center; align-self: center; max-width: 100%; }
.em-conta-botao { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; min-height: 32px; padding: 5px 0; border: 0; border-radius: 8px; background: none; font: inherit; font-size: 14px; color: var(--cor-texto-suave); text-align: left; cursor: pointer; }
.em-conta-botao b { font-size: 16px; font-weight: 700; color: var(--cor-texto); }
.em-conta-botao b.neg { color: var(--cor-saida-texto, var(--cor-saida)); }
.em-conta-botao:hover b { text-decoration: underline; text-underline-offset: 3px; }
.em-conta-botao:focus-visible { outline: 2px solid var(--cor-primaria); outline-offset: 2px; }
</style>

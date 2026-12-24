<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import BarraRodape from './BarraRodape.vue';
import AvisoToast from './AvisoToast.vue';
import LancamentoModal from './LancamentoModal.vue';
import RecorrenciaModal from './RecorrenciaModal.vue';
import RegraModal from './RegraModal.vue';
import RevisarModal from './RevisarModal.vue';
import { novaRegraAberta, acaoRapidaFoiSalva } from '../services/acoesRapidas.js';
import { avisar as avisarRegra } from '../services/avisos.js';
import TopoApp from './TopoApp.vue';
import AvisoArmazenamento from './AvisoArmazenamento.vue';
import { remontagemTransacoes } from '../services/nav.js';
import { ehCelular } from '../services/layout.js';

const router = useRouter();
const route = useRoute();
const usuario = ref(null);

const chaveTela = computed(() => (route.name === 'transacoes' ? `t${remontagemTransacoes.value}` : 'p'));
// Anotação 107: resultado do primeiro backup no Google, feito na tela de acesso logo depois do cadastro.
onMounted(() => {
  let r = null;
  try { r = sessionStorage.getItem('sf:primeiro-backup'); sessionStorage.removeItem('sf:primeiro-backup'); } catch { /* sem sessão */ }
  if (r === 'ok') avisarRegra('Primeiro backup guardado na sua conta Google.', { tipo: 'ok', duracao: 8000 });
  else if (r === 'falhou') avisarRegra('Não foi possível enviar o primeiro backup agora.', { tipo: 'alerta', duracao: 12000, detalhe: 'Seu acesso foi criado. Faça o backup em Mais › Dados e backup.' });
});
onMounted(async () => {
  const resposta = await fetch('/api/auth/me', { credentials: 'include' });
  if (!resposta.ok) {
    router.push('/login');
    return;
  }
  usuario.value = await resposta.json();
});
</script>

<template>
  <div class="casca" :class="{ 'casca-celular': ehCelular }" v-if="usuario">
    <main class="conteudo">
      <TopoApp :usuario="usuario" />
      <AvisoArmazenamento v-if="route.name === 'dashboard'" />
      <div :key="chaveTela" class="tela"><slot /></div>
    </main>

    <!-- Celular: rodapé colado embaixo. Tablet e PC: a mesma barra, flutuante e com mais itens (anotação 121) -->
    <BarraRodape :key="ehCelular ? 'celular' : 'flutuante'" :flutuante="!ehCelular" />
    <LancamentoModal />
    <!-- Homologação 1.0, seção 12: "Criar recorrência" e "Regra de transação" do "+" -->
    <RecorrenciaModal />
    <RevisarModal />
    <RegraModal :aberto="novaRegraAberta" :inicial="{}" @fechar="novaRegraAberta = false" @salvo="(r) => { novaRegraAberta = false; acaoRapidaFoiSalva(); avisarRegra(r && r.aplicadas ? `Regra criada e aplicada a ${r.aplicadas} transações.` : 'Regra criada.', { rota: '/regras' }); }" />
    <AvisoToast />
  </div>
</template>

<style scoped>
.casca { display: grid; grid-template-columns: minmax(0, 1fr); min-height: 100%; }

.tela { display: contents; }

/* Sem espaço próprio acima: o TopoApp (altura fixa) + --espaco-secao definem onde o conteúdo começa, igual em todas as páginas */
.conteudo {
  padding: 0 var(--margem-tela) var(--espaco-fim);
  overflow-x: hidden;
  min-width: 0;
}

/* A barra fica fixa embaixo: o fim da página ganha espaço para nada ficar escondido atrás dela */
.casca .conteudo { padding-bottom: calc(128px + env(safe-area-inset-bottom, 0px)); }
.casca-celular .conteudo { padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px)); }
</style>

<style>
/* Anotação 63: o título da página fica só no TopoApp. O <h1> próprio das telas antigas (Apoie, Custo de vida, Manual,
   Regras, Mais, Perfil) some aqui, para nenhuma tela somar uma linha extra acima do conteúdo. */
.casca .tela > .pagina > h1:first-child { display: none; }
</style>

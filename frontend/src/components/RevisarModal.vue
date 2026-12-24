<script setup>
// "A revisar" em pop-up centralizado, no tablet e no PC (pedido de 24/12). Montado uma vez no AppLayout.
// Abre sempre que algo leva a /revisar (ver router.js); no celular continua a página inteira.
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import Modal from './Modal.vue';
import RevisarConteudo from './RevisarConteudo.vue';
import { revisarAberto } from '../services/revisar.js';
import { lancamentoFoiSalvo } from '../services/lancamento.js';

const route = useRoute();
const qtd = ref(null);
function fechar() {
  if (!revisarAberto.value) return;
  revisarAberto.value = false;
  lancamentoFoiSalvo(); // a página de trás atualiza totais e contadores
}
watch(revisarAberto, (sim) => { if (sim) qtd.value = null; });
watch(() => route.path, fechar); // "Preencher" leva ao Perfil: a janela sai da frente
</script>

<template>
  <Modal :aberto="revisarAberto" :titulo="qtd ? `A revisar · ${qtd} ${qtd === 1 ? 'lançamento' : 'lançamentos'}` : 'A revisar'" :largura="880" @fechar="fechar">
    <RevisarConteudo janela data-revisar-janela @quantidade="(n) => (qtd = n)" @fechar="fechar" />
  </Modal>
</template>

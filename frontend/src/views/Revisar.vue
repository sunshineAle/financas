<script setup>
// 1.2 (pedido de 05/11, 16h24): "A revisar" é página própria no celular. No tablet e no PC, /revisar abre em pop-up
// por cima da página atual (router.js + RevisarModal.vue, pedido de 24/12).
import CabecalhoPagina from '../components/CabecalhoPagina.vue';
import RevisarConteudo from '../components/RevisarConteudo.vue';
</script>

<template>
  <div class="pagina">
    <CabecalhoPagina titulo="A revisar" sem-mes>
      <template #corpo><RevisarConteudo /></template>
    </CabecalhoPagina>
  </div>
</template>

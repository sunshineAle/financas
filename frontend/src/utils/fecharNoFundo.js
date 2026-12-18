// Fecha uma janela pelo clique no fundo só quando o clique COMEÇOU e TERMINOU no fundo.
// Com @click.self, arrastar para selecionar um texto dentro da janela e soltar o mouse fora dela fechava a janela
// (o navegador manda o "click" para o fundo). Uso: const fundo = fecharNoFundo(() => emit('fechar'));
//   <div class="fundo" @pointerdown="fundo.inicio" @click="fundo.fim">
export function fecharNoFundo(fechar) {
  let comecouNoFundo = false;
  return {
    inicio: (e) => { comecouNoFundo = e.target === e.currentTarget; },
    fim: (e) => {
      const ok = comecouNoFundo && e.target === e.currentTarget;
      comecouNoFundo = false;
      if (ok) fechar(e);
    },
  };
}

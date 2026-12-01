async function finalizarPedidoMoodCarioca(dadosPedido) {
  var pedidoId = "MC" + Date.now().toString().slice(-6);
  var payloadPix = MoodDanfe.gerarPayloadPix({
    valor: dadosPedido.total,
    txid: pedidoId
  });
  var qrObj = MoodDanfe.criarQrCodeData(payloadPix);
  var chaveAcesso = MoodDanfe.gerarChaveAcesso(pedidoId);

  var pedidoCompleto = Object.assign({}, dadosPedido, {
    id: pedidoId,
    data: new Date().toLocaleString("pt-BR"),
    payloadPix: payloadPix,
    qrDataUrl: qrObj.dataUrl,
    chaveAcesso: chaveAcesso
  });

  // 1. Renderiza na tela do checkout (#checkBody)
  var checkBody = document.getElementById("checkBody");
  checkBody.innerHTML =
    "<h2>Pedido #" + pedidoId + " confirmado!</h2>" +
    "<p>Enviamos o seu <strong>DANFE personalizado em PDF</strong> e o código Pix para <strong>" + dadosPedido.email + "</strong>.</p>" +
    "<div class='qr'>" + qrObj.svg + "</div>" +
    "<textarea id='cola' rows='3' readonly>" + payloadPix + "</textarea>" +
    "<button type='button' class='btn btn-accent' id='btnCopiarPix'>Copiar código Pix</button> " +
    "<button type='button' class='btn ghost' id='btnAbrirDanfe'>Baixar / Imprimir DANFE (PDF)</button>";

  document.getElementById("btnCopiarPix").onclick = function () {
    navigator.clipboard.writeText(payloadPix);
    this.textContent = "Código Pix copiado ✓";
  };

  document.getElementById("btnAbrirDanfe").onclick = function () {
    MoodDanfe.abrirDanfeJanela(pedidoCompleto);
  };

  // 2. Envia para o Google Apps Script disparar o e-mail com o DANFE em PDF anexo
  if (window.LOJA_CONFIG && window.LOJA_CONFIG.apiUrl) {
    await fetch(window.LOJA_CONFIG.apiUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        acao: "novo_pedido_danfe",
        pedido: pedidoCompleto,
        htmlDanfe: MoodDanfe.gerarHtmlDanfe(pedidoCompleto)
      })
    });
  }
}

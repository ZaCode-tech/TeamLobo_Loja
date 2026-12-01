function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (data.acao !== "ENVIAR_DANFE") {
      return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
    }

    var pedido = data.pedido;
    var cliente = pedido.cliente;
    var assunto = "Mood Carioca · Sua DANFE e Comprovante do Pedido #" + pedido.numeroNF;

    var htmlCompletoPdf =
      "<!DOCTYPE html><html><head><meta charset='UTF-8'><style>" +
      "body{font-family:Arial,sans-serif;color:#140910;padding:24px;}" +
      ".danfe-wrap{border:2px solid #140910;border-radius:10px;padding:18px;background:#fff7fa;}" +
      ".danfe-header{border-bottom:2px solid #140910;padding-bottom:12px;margin-bottom:12px;}" +
      ".danfe-table{width:100%;border-collapse:collapse;margin:12px 0;}" +
      ".danfe-table th{background:#140910;color:#ffd166;padding:8px;text-align:left;}" +
      ".danfe-table td{padding:8px;border-bottom:1px solid #ddd;}" +
      "</style></head><body>" +
      data.danfeHtml +
      "</body></html>";

    var pdfBlob = Utilities.newBlob(htmlCompletoPdf, "text/html", "DANFE-MoodCarioca-" + pedido.numeroNF + ".html")
      .getAs("application/pdf")
      .setName("DANFE-MoodCarioca-" + pedido.numeroNF + ".pdf");

    var corpoEmailHtml =
      "<div style='font-family:Arial,sans-serif;max-width:600px;margin:auto;border:2px solid #e6196e;border-radius:14px;overflow:hidden'>" +
        "<div style='background:#e6196e;color:#fff7fa;padding:22px;text-align:center'>" +
          "<h1 style='margin:0;font-size:24px'>MOOD CARIOCA</h1>" +
          "<p style='margin:6px 0 0;color:#ffd166;font-weight:bold'>Ateliê &amp; Confecção Própria · Rio de Janeiro</p>" +
        "</div>" +
        "<div style='padding:22px;background:#fff7fa;color:#140910'>" +
          "<p>Olá, <strong>" + cliente.nome + "</strong>!</p>" +
          "<p>Recebemos o seu pedido <strong>#" + pedido.numeroNF + "</strong>. Em anexo está a sua <strong>DANFE personalizada em PDF</strong>.</p>" +
          "<p><strong>Chave de Acesso:</strong><br><code style='background:#fff;padding:6px;border-radius:6px;display:inline-block'>" + pedido.chaveAcesso + "</code></p>" +
          "<p><strong>Total:</strong> R$ " + Number(pedido.total).toFixed(2).replace(".", ",") + " (" + pedido.pagamento.toUpperCase() + ")</p>" +
          "<p style='margin-top:18px;font-size:13px;color:#5c2840'>Qualquer dúvida, fale direto com a nossa fábrica no WhatsApp: <strong>(21) 98281-4880</strong>.</p>" +
        "</div>" +
      "</div>";

    MailApp.sendEmail({
      to: cliente.email,
      subject: assunto,
      htmlBody: corpoEmailHtml,
      name: "Mood Carioca · Ateliê & Fábrica",
      attachments: [pdfBlob]
    });

    return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);
  }
}

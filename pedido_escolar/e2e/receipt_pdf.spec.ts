import { test, expect } from '@playwright/test';

test('Item 9: comprovante oficial PDF, QR e mobile', async ({ page }) => {
  const order = {
    id: 'receipt-e2e',
    order_number: 'SEV-TEST-PDF',
    campaign_id: 'campaign-test',
    customer_name: 'Responsável Teste',
    customer_whatsapp: '+5596999999999',
    total_amount_cents: 7000,
    total_items: 2,
    payment_method: 'PIX',
    order_status: 'CONFIRMADO',
    payment_status: 'PAGO',
    production_status: 'PENDENTE',
    delivery_status: 'AGUARDANDO_RETIRADA',
    qr_token: 'receipt-e2e-token',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    school: { id:'s', store_id:'st', name:'Colégio Conceito', logo_url:null, is_active:true, created_at:new Date().toISOString() },
    campaign: { id:'c', school_id:'s', name:'Little Games 2026', is_active:true, starts_at:'2026-10-01', ends_at:'2026-10-07', delivery_estimate:'20 a 25 dias após o fechamento', created_at:new Date().toISOString() },
    items: [
      { id:'i1', order_id:'receipt-e2e', class_id:'cl1', class_name:'1º Ano', student_name:'Aluno Um', size_label:'10', unit_price_cents:3000, quantity:1, subtotal_cents:3000, personalizations:[{id:'p1',piece_index:1,student_name:'Aluno Um',custom_name:'ALUNO',custom_number:'10'}] },
      { id:'i2', order_id:'receipt-e2e', class_id:'cl2', class_name:'5º Ano', student_name:'Aluno Dois', size_label:'GG', unit_price_cents:4000, quantity:1, subtotal_cents:4000, personalizations:[] }
    ]
  };

  await page.route('**/rest/v1/rpc/rpc_get_public_order_by_qr', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(order) });
  });

  await page.goto('/pedido/receipt-e2e-token');
  await expect(page.getByText('QR CODE DE RETIRADA NA LOJA')).toBeVisible();
  await expect(page.getByText(/Este QR Code NÃO realiza pagamento/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Baixar Comprovante Oficial/ })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Baixar Comprovante Oficial/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('pedido_SEV-TEST-PDF.pdf');
  const path = await download.path();
  expect(path).toBeTruthy();
  await download.saveAs('item9-comprovante.pdf');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: /Baixar Comprovante Oficial/ })).toBeVisible();
  await expect(page.getByText('QR CODE DE RETIRADA NA LOJA')).toBeVisible();
});

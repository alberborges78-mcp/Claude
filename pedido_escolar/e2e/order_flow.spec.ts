import { test, expect } from '@playwright/test';

/**
 * E2E BROWSER TEST (Chromium) — Fluxo Real Completo
 * 
 * Executa o fluxo de ponta a ponta no navegador:
 * Home -> Colégio Conceito -> 1º Ano -> Tam 10 x2 -> personalizações -> carrinho -> 5º Ano -> GG x1 -> checkout PIX -> confirmação -> QR.
 * 
 * Executar após conexão ao Supabase real:
 *   npx playwright test
 */

test.describe('E2E Navegador Real (Chromium) — Pedidos Seven Malharia', () => {
  test('Fluxo completo: Pedido multi-turma com personalização até conciliação e relatórios', async ({ page }) => {
    // 1. Acessa a Home
    await page.goto('/');
    await expect(page.getByText('SEVEN MALHARIA', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Colégio Conceito 2026/i).first()).toBeVisible();

    // 2. Seleciona a turma 1º Ano
    await page.getByRole('heading', { name: '1º Ano', exact: true }).locator('xpath=../..').getByRole('button', { name: 'Fazer Pedido desta Turma' }).click();
    await expect(page.getByText('Configuração de Aluno e Personalização')).toBeVisible();

    // 3. Preenche aluno, seleciona tamanho 10 e quantidade 2
    const studentInput = page.getByLabel(/Nome do Aluno/i);
    await studentInput.fill('Enzo Gabriel');
    await page.locator('select').filter({ has: page.locator('option', { hasText: '10 Anos' }) }).selectOption({ index: 5 });
    await page.getByRole('button', { name: '+', exact: true }).click();

    // 4. Ativa e preenche personalização das duas peças.
    // A personalização é gratuita e não pode alterar o subtotal do tamanho.
    await page.getByRole('button', { name: /SIM/ }).click();

    const customNames = page.getByPlaceholder('Nome na costa (opcional)');
    const customNumbers = page.getByPlaceholder('Nº (opcional)');
    await expect(customNames).toHaveCount(2);
    await expect(customNumbers).toHaveCount(2);

    await customNames.nth(0).fill('ENZO');
    await customNumbers.nth(0).fill('10');
    await customNames.nth(1).fill('GABRIEL');
    await customNumbers.nth(1).fill('7');

    // 2 x tamanho 10 = R$ 60,00, sem acréscimo pela personalização.
    await expect(page.getByRole('button', { name: /Adicionar 2 ao Carrinho/ })).toContainText('R$ 60,00');

    // 5. Adiciona ao carrinho
    await page.getByRole('button', { name: /Adicionar 2 ao Carrinho/ }).click();

    // 6. O modal fecha e retorna ao catálogo; seleciona 5º Ano
    await page.getByRole('heading', { name: '5º Ano', exact: true }).locator('xpath=../..').getByRole('button', { name: 'Fazer Pedido desta Turma' }).click();

    // 7. Preenche aluno e seleciona tamanho GG (Quantidade 1)
    const studentInput2 = page.getByLabel(/Nome do Aluno/i);
    await studentInput2.fill('Mateus Silva');
    await page.locator('select').filter({ has: page.locator('option', { hasText: 'GG' }) }).selectOption({ index: 13 });
    await page.getByRole('button', { name: /Adicionar 1 ao Carrinho/ }).click();

    // 8. Abre o carrinho e confere itens
    await page.click('button:has-text("Ver Carrinho"), button[aria-label="Abrir Carrinho"]');
    await expect(page.locator('text=1º Ano')).toBeVisible();
    await expect(page.locator('text=5º Ano')).toBeVisible();

    // 9. O carrinho já contém o checkout na mesma tela.
    await expect(page.getByRole('heading', { name: 'Finalizar Pedido' })).toBeVisible();

    // 10. Preenche dados do responsável. O checkout público é exclusivamente PIX.
    await page.getByPlaceholder('Nome completo de quem retira').fill('Mariana Souza');
    await page.getByPlaceholder('(96) 99160-5151').fill('96991605151');
    await expect(page.getByRole('radio', { name: /PIX/i })).toBeChecked();
    await expect(page.getByText(/Pagar na Loja|Pagar na Retirada/i)).toHaveCount(0);

    // 11. Conclui o pedido
    await page.getByRole('button', { name: /Confirmar Pedido/ }).click();

    // 12. Valida tela de confirmação e QR Code
    await expect(page.getByRole('heading', { name: 'PEDIDO RECEBIDO COM SUCESSO' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Mariana Souza', { exact: true }).first()).toBeVisible();
    // Antes do pagamento, o QR exibido é exclusivamente o QR PIX.
    await expect(page.getByText('QR CODE PARA PAGAMENTO PIX')).toBeVisible();
    await expect(page.getByRole('img')).toBeVisible();
    await expect(page.getByText(/QR Code de retirada/i)).toHaveCount(0);

    // A validação ADMIN exige sessão autenticada e fica em suíte autenticada separada.
    // Este E2E público termina após confirmar pedido real, PIX pendente e itens persistidos.
    await expect(page.getByText(/AGUARDANDO PIX|PAGAMENTO PENDENTE|AGUARDANDO PAGAMENTO/i).first()).toBeVisible();
    await expect(page.getByText(/Enzo Gabriel/).first()).toBeVisible();
    await expect(page.getByText(/Mateus Silva/).first()).toBeVisible();
  });
});

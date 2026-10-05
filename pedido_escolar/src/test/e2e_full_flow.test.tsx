import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';
import { db } from '../services/db';

describe('E2E DOM Integration — Sequência Completa de Produção (Seção 15)', () => {
  beforeEach(() => {
    db.resetToDefaultSeed();
    window.history.pushState({}, '', '/');
  });

  it('Executa o fluxo público completo do responsável com múltiplas turmas', async () => {
    render(<App />);

    // 1. Catálogo inicial: localiza card do 1º Ano e clica para pedir
    expect(screen.getByText(/Colégio Conceito 2026/i)).toBeInTheDocument();
    
    const pedido1AnoBtns = await screen.findAllByRole('button', { name: /Fazer Pedido desta Turma/i });
    // Clica no botão correspondente ao 1º Ano (índice 4 no seed das 9 turmas)
    fireEvent.click(pedido1AnoBtns[4]);

    // Modal de configuração do 1º Ano
    await waitFor(() => {
      expect(screen.getByText('Configuração de Aluno e Personalização')).toBeInTheDocument();
    });

    // Preenche Aluno: Enzo Gabriel
    const studentInput = screen.getByPlaceholderText('Ex: Pedro Henrique Alencar');
    fireEvent.change(studentInput, { target: { value: 'Enzo Gabriel' } });

    // Seleciona tamanho 10
    const size10Select = screen.getAllByRole('combobox')[0];
    fireEvent.change(size10Select, { target: { value: '10' } });

    // Altera quantidade para 2 (clica em +)
    const plusBtn = screen.getByRole('button', { name: '+' });
    fireEvent.click(plusBtn);

    // Ativa personalização no tamanho selecionado e preenche os campos
    fireEvent.click(screen.getByRole('button', { name: /SIM/i }));
    const customNameInputs = screen.getAllByPlaceholderText('Nome na costa (opcional)');
    const customNumberInputs = screen.getAllByPlaceholderText('Nº (opcional)');

    fireEvent.change(customNameInputs[0], { target: { value: 'ENZO' } });
    fireEvent.change(customNumberInputs[0], { target: { value: '10' } });

    fireEvent.change(customNameInputs[1], { target: { value: 'GABRIEL' } });
    fireEvent.change(customNumberInputs[1], { target: { value: '7' } });

    // Adiciona ao carrinho
    const addCartBtn = screen.getByRole('button', { name: /Adicionar.*ao Carrinho/i });
    fireEvent.click(addCartBtn);

    // 2. Agora seleciona a turma do 5º Ano
    const pedido5AnoBtns = await screen.findAllByRole('button', { name: /Fazer Pedido desta Turma/i });
    fireEvent.click(pedido5AnoBtns[8]); // 5º Ano

    await waitFor(() => {
      expect(screen.getByText('Configuração de Aluno e Personalização')).toBeInTheDocument();
    });

    const studentInput5 = screen.getByPlaceholderText('Ex: Pedro Henrique Alencar');
    fireEvent.change(studentInput5, { target: { value: 'Mateus Silva' } });

    const sizeGGSelect = screen.getAllByRole('combobox')[0];
    fireEvent.change(sizeGGSelect, { target: { value: 'GG' } });

    const addCartBtn5 = screen.getByRole('button', { name: /Adicionar.*ao Carrinho/i });
    fireEvent.click(addCartBtn5);

    // 3. Abre o Carrinho (seleciona o botão de carrinho)
    const cartHeaderBtns = screen.getAllByRole('button', { name: /Carrinho/i });
    fireEvent.click(cartHeaderBtns[0]);

    await waitFor(() => {
      expect(screen.getByText('Finalizar Pedido')).toBeInTheDocument();
      expect(screen.getByText('3 peças selecionadas')).toBeInTheDocument();
    });

    // 4. Preenche formulário de checkout
    const customerNameInput = screen.getByPlaceholderText('Nome completo de quem retira');
    fireEvent.change(customerNameInput, { target: { value: 'Mariana Souza' } });

    const whatsappInput = screen.getByPlaceholderText('(96) 99160-5151');
    fireEvent.change(whatsappInput, { target: { value: '96991605151' } });

    // PIX é a forma de pagamento disponível nesta campanha.
    const pixRadio = screen.getByDisplayValue('PIX');
    fireEvent.click(pixRadio);

    // Submete o formulário
    const submitOrderBtn = screen.getByRole('button', { name: /Confirmar Pedido/i });
    const checkoutForm = submitOrderBtn.closest('form')!;
    fireEvent.submit(checkoutForm);

    // 5. Verifica tela de Comprovante / Pedido Confirmado
    await waitFor(() => {
      expect(screen.getByText(/SEVEN MALHARIA • PEDIDO REGISTRADO/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Mariana Souza/i).length).toBeGreaterThan(0);
      expect(screen.getByText('AGUARDANDO PAGAMENTO')).toBeInTheDocument();
      expect(screen.queryByText('TOKEN OFICIAL')).not.toBeInTheDocument();
    });

    const orders = db.getOrders();
    expect(orders.length).toBe(1);
    const createdOrder = orders[0];
    expect(createdOrder.customer_name).toBe('Mariana Souza');
    expect(createdOrder.total_items).toBe(3);
    // 2x R$ 30 (Tam 10) + 1x R$ 40 (Tam GG) = R$ 100,00 (10000 cents)
    expect(createdOrder.total_amount_cents).toBe(10000);

    // O fluxo ADMIN autenticado é validado separadamente; este teste DOM não contorna Supabase Auth.
  });
});

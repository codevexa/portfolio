"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Recarrega os dados da página sozinho, de tempo em tempo.
 *
 * Existe por um motivo específico: no Pix o comprador paga no app do
 * banco e muitas vezes fecha a tela da InfinitePay sem clicar em
 * "Continuar" — e é esse clique que traz ele de volta com os códigos da
 * transação. Quando a confirmação chega por outro caminho (o webhook ou
 * o vendedor conferindo no painel), a tela do cliente passa a mostrar o
 * pedido aprovado por conta própria, sem ninguém pagar de novo.
 *
 * Só busca dados; não muda nada no servidor.
 */
export function AutoAtualiza({ segundos = 15 }: { segundos?: number }) {
  const router = useRouter();

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, segundos * 1000);
    return () => clearInterval(id);
  }, [router, segundos]);

  return null;
}

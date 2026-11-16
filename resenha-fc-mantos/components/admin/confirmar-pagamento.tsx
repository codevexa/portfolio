"use client";

import { useActionState } from "react";
import {
  confirmarPedidoNaInfinitePay,
  type ActionState,
} from "@/app/admin/actions";
import { Erro, Ok, inputCls } from "./form-ui";
import { useFormStatus } from "react-dom";

function Botao() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-full bg-ink px-7 py-3 text-[13px] font-bold text-white transition hover:bg-ink/85 disabled:opacity-50"
    >
      {pending ? "Consultando a InfinitePay…" : "Conferir e confirmar"}
    </button>
  );
}

/**
 * Resgate de um pedido que ficou pendente porque o aviso da InfinitePay
 * não chegou. O vendedor copia os dois códigos da venda no app da
 * InfinitePay; o servidor pergunta ao /payment_check se está pago.
 * Nada aqui marca o pedido como pago por conta própria.
 */
export function ConfirmarPagamento({ id }: { id: string }) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    confirmarPedidoNaInfinitePay,
    null,
  );

  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h2 className="mb-1 text-[13px] font-bold tracking-[0.1em] text-ink-soft">
        CONFIRMAR NA INFINITEPAY
      </h2>
      <p className="mb-4 text-[12px] leading-relaxed text-ink-soft">
        Use quando o cliente pagou mas o pedido continuou pendente — no Pix
        isso acontece quando ele fecha a tela sem clicar em “Continuar”. No
        app da InfinitePay abra <strong>Suas vendas</strong>, filtre por{" "}
        <strong>Checkout integrado</strong>, abra a venda e copie o{" "}
        <strong>ID da transação</strong> e o <strong>código da fatura</strong>.
        Quem decide se está pago é a InfinitePay, não este botão.
      </p>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="id" value={id} />
        <Erro msg={state?.erro} />
        <Ok msg={state?.ok} />

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-bold">
              ID da transação
            </span>
            <input
              name="transaction_nsu"
              required
              autoComplete="off"
              placeholder="transaction_nsu"
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-bold">
              Código da fatura
            </span>
            <input
              name="slug"
              required
              autoComplete="off"
              placeholder="slug da fatura"
              className={inputCls}
            />
          </label>
        </div>

        <Botao />
      </form>
    </section>
  );
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/products";
import { ICONES_GARANTIA, TEXTOS_PADRAO, type TextKey } from "@/lib/texts";

export type ActionState = { ok?: string; erro?: string } | null;

/** Revalida o site inteiro: o que o vendedor salva aparece na hora. */
function revalidarLoja() {
  revalidatePath("/", "layout");
}

function num(v: FormDataEntryValue | null): number | null {
  if (v == null) return null;
  const s = String(v).replace(/\./g, "").replace(",", ".").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function listaDe(v: FormDataEntryValue | null): string[] {
  return String(v ?? "")
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function dadosDoProduto(form: FormData) {
  const nome = String(form.get("nome") ?? "").trim();
  const preco = num(form.get("preco"));
  const precoDe = num(form.get("preco_de"));

  if (!nome) return { erro: "Dá um nome pro produto." as const };
  if (preco === null || preco < 0) return { erro: "Preço inválido." as const };
  if (precoDe !== null && precoDe <= preco) {
    return { erro: 'O "preço de" precisa ser maior que o preço de venda.' as const };
  }

  const tamanhos = listaDe(form.get("tamanhos"));
  const lista = tamanhos.length ? tamanhos : ["P", "M", "G", "GG", "XGG"];
  const estoque: Record<string, number> = {};
  for (const t of lista) {
    const n = Number(form.get(`estoque_${t}`) ?? 0);
    estoque[t] = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  return {
    dados: {
      nome,
      slug: slugify(String(form.get("slug") ?? "").trim() || nome),
      clube: String(form.get("clube") ?? "") || null,
      liga: String(form.get("liga") ?? "") || null,
      categoria: String(form.get("categoria") ?? "camisas"),
      preco,
      preco_de: precoDe,
      // a loja não trabalha com pronta entrega; a coluna fica sempre falsa
      pronta_entrega: false,
      ativo: form.get("ativo") === "on",
      tamanhos: lista,
      controla_estoque: form.get("controla_estoque") === "on",
      estoque,
      foto_url: String(form.get("foto_url") ?? "").trim() || null,
      descricao: String(form.get("descricao") ?? "").trim() || null,
      ordem: Number(form.get("ordem") ?? 0) || 0,
    },
  };
}

export async function salvarProduto(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const id = String(form.get("id") ?? "");
  const parsed = dadosDoProduto(form);
  if ("erro" in parsed) return { erro: parsed.erro };

  const supabase = await createClient();

  if (id) {
    const { error } = await supabase
      .from("products")
      .update(parsed.dados)
      .eq("id", id);
    if (error) return { erro: traduzir(error.message) };
  } else {
    const { error } = await supabase.from("products").insert(parsed.dados);
    if (error) return { erro: traduzir(error.message) };
  }

  revalidarLoja();
  redirect("/admin?salvo=1");
}

export async function excluirProduto(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("products").delete().eq("id", id);
  revalidarLoja();
  redirect("/admin?excluido=1");
}

const CAMPOS_ALTERNAVEIS: Record<string, string[]> = {
  products: ["ativo"],
  clubs: ["ativo", "destaque"],
  leagues: ["ativo"],
  banners: ["ativo"],
  categories: ["ativo", "destaque"],
  coupons: ["ativo"],
  faqs: ["ativo"],
  depoimentos: ["ativo"],
  garantias: ["ativo"],
};

export async function alternarCampo(form: FormData) {
  const id = String(form.get("id") ?? "");
  const campo = String(form.get("campo") ?? "");
  const tabela = String(form.get("tabela") ?? "products");
  const valor = String(form.get("valor") ?? "") === "true";
  const volta = String(form.get("volta") ?? "/admin");

  if (!id || !CAMPOS_ALTERNAVEIS[tabela]?.includes(campo)) return;

  const supabase = await createClient();
  await supabase
    .from(tabela)
    .update({ [campo]: !valor })
    .eq("id", id);

  revalidarLoja();
  revalidatePath(volta);
}

/* ------------------------------------------------------------------ */
/* Banners                                                             */
/* ------------------------------------------------------------------ */

export async function salvarBanner(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const titulo = String(form.get("titulo") ?? "").trim();
  if (!titulo) return { erro: "O banner precisa de um título." };

  const dados = {
    etiqueta: String(form.get("etiqueta") ?? "").trim(),
    titulo,
    texto: String(form.get("texto") ?? "").trim(),
    cta_texto: String(form.get("cta_texto") ?? "").trim(),
    cta_link: String(form.get("cta_link") ?? "/").trim() || "/",
    imagem_url: String(form.get("imagem_url") ?? "").trim() || null,
    cor_fundo: String(form.get("cor_fundo") ?? "#0b0b0b"),
    cor_destaque: String(form.get("cor_destaque") ?? "#e3ff00"),
    ativo: form.get("ativo") === "on",
    ordem: Number(form.get("ordem") ?? 0) || 0,
  };

  const supabase = await createClient();
  const id = String(form.get("id") ?? "");
  const { error } = id
    ? await supabase.from("banners").update(dados).eq("id", id)
    : await supabase.from("banners").insert(dados);

  if (error) return { erro: traduzir(error.message) };

  revalidarLoja();
  redirect("/admin/banners?salvo=1");
}

export async function excluirBanner(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("banners").delete().eq("id", id);
  revalidarLoja();
  redirect("/admin/banners?excluido=1");
}

/* ------------------------------------------------------------------ */
/* Times                                                               */
/* ------------------------------------------------------------------ */

export async function salvarTime(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const nome = String(form.get("nome") ?? "").trim();
  if (!nome) return { erro: "O time precisa de um nome." };

  const idAtual = String(form.get("id_atual") ?? "");
  const id = slugify(String(form.get("id") ?? "").trim() || nome);

  const dados = {
    id,
    nome,
    liga: String(form.get("liga") ?? "") || null,
    cor1: String(form.get("cor1") ?? "#121212"),
    cor2: String(form.get("cor2") ?? "#e3ff00"),
    padrao: String(form.get("padrao") ?? "solid"),
    logo_url: String(form.get("logo_url") ?? "").trim() || null,
    ativo: form.get("ativo") === "on",
    destaque: form.get("destaque") === "on",
    ordem: Number(form.get("ordem") ?? 0) || 0,
  };

  const supabase = await createClient();
  const { error } = idAtual
    ? await supabase.from("clubs").update(dados).eq("id", idAtual)
    : await supabase.from("clubs").insert(dados);

  if (error) return { erro: traduzir(error.message) };

  revalidarLoja();
  redirect("/admin/times?salvo=1");
}

export async function excluirTime(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("clubs").delete().eq("id", id);
  revalidarLoja();
  redirect("/admin/times?excluido=1");
}

/* ------------------------------------------------------------------ */
/* Ligas                                                               */
/* ------------------------------------------------------------------ */

export async function salvarLiga(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const nome = String(form.get("nome") ?? "").trim();
  if (!nome) return { erro: "A liga precisa de um nome." };

  const idAtual = String(form.get("id_atual") ?? "");
  const dados = {
    id: slugify(String(form.get("id") ?? "").trim() || nome),
    nome,
    descricao: String(form.get("descricao") ?? "").trim(),
    cor_fundo: String(form.get("cor_fundo") ?? "#0b0b0b"),
    cor_destaque: String(form.get("cor_destaque") ?? "#e3ff00"),
    ativo: form.get("ativo") === "on",
    ordem: Number(form.get("ordem") ?? 0) || 0,
  };

  const supabase = await createClient();
  const { error } = idAtual
    ? await supabase.from("leagues").update(dados).eq("id", idAtual)
    : await supabase.from("leagues").insert(dados);

  if (error) return { erro: traduzir(error.message) };

  revalidarLoja();
  return { ok: `Liga "${nome}" salva.` };
}

export async function excluirLiga(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("leagues").delete().eq("id", id);
  revalidarLoja();
  revalidatePath("/admin/ligas");
}

export async function salvarConfig(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const whatsapp = String(form.get("whatsapp") ?? "").replace(/\D/g, "");
  if (whatsapp && (whatsapp.length < 12 || whatsapp.length > 13)) {
    return {
      erro: "WhatsApp deve ter DDI + DDD + número, ex.: 5583999998888.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("settings")
    .update({
      nome_loja: String(form.get("nome_loja") ?? "").trim() || "Resenha FC Mantos",
      whatsapp,
      instagram: String(form.get("instagram") ?? "").replace("@", "").trim(),
      horario: String(form.get("horario") ?? "").trim(),
      abre_hora: Number(form.get("abre_hora") ?? 8),
      fecha_hora: Number(form.get("fecha_hora") ?? 18),
      dias_abertos: form.getAll("dias_abertos").map((d) => Number(d)),
      desconto_percentual: Math.min(90, Math.max(0, num(form.get("desconto")) ?? 0)),
      frete_centavos: Math.max(0, Math.round((num(form.get("frete")) ?? 0) * 100)),
      frase_topo: listaDe(form.get("frase_topo")),
      pagamentos: listaDe(form.get("pagamentos")),
    })
    .eq("id", 1);

  if (error) return { erro: traduzir(error.message) };

  revalidarLoja();
  return { ok: "Configurações salvas. O site já está atualizado." };
}

/** Login do vendedor. Server action: funciona mesmo antes da página hidratar. */
export async function entrar(form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  const senha = String(form.get("senha") ?? "");
  const destino = String(form.get("next") || "/admin");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password: senha,
  });

  if (error) {
    const motivo = error.message.toLowerCase().includes("invalid")
      ? "senha"
      : "erro";
    redirect(`/admin/login?e=${motivo}`);
  }

  redirect(destino.startsWith("/admin") ? destino : "/admin");
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}

function traduzir(msg: string) {
  if (msg.includes("duplicate key") && msg.includes("slug")) {
    return "Já existe um produto com esse endereço (slug). Mude o nome ou o slug.";
  }
  if (msg.includes("duplicate key")) {
    return "Já existe um registro com esse endereço (slug). Escolha outro.";
  }
  if (msg.includes("violates foreign key")) {
    return "Esse item está em uso por produtos. Desative em vez de excluir.";
  }
  if (msg.includes("row-level security")) {
    return "Sua conta não tem permissão para essa alteração.";
  }
  return msg;
}

/* ------------------------------------------------------------------ */
/* Categorias                                                          */
/* ------------------------------------------------------------------ */

export async function salvarCategoria(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const nome = String(form.get("nome") ?? "").trim();
  if (!nome) return { erro: "A categoria precisa de um nome." };

  const idAtual = String(form.get("id_atual") ?? "");
  const id = slugify(String(form.get("id") ?? "").trim() || nome);
  if (!id) return { erro: "Não consegui gerar o endereço da categoria." };

  const dados = {
    id,
    nome,
    descricao: String(form.get("descricao") ?? "").trim(),
    cor_fundo: String(form.get("cor_fundo") ?? "#0b0b0b"),
    cor_destaque: String(form.get("cor_destaque") ?? "#e3ff00"),
    ativo: form.get("ativo") === "on",
    destaque: form.get("destaque") === "on",
    ordem: Number(form.get("ordem") ?? 0) || 0,
  };

  const supabase = await createClient();
  const { error } = idAtual
    ? await supabase.from("categories").update(dados).eq("id", idAtual)
    : await supabase.from("categories").insert(dados);

  if (error) return { erro: traduzir(error.message) };

  revalidarLoja();
  revalidatePath("/admin/categorias");
  return { ok: `Categoria "${nome}" salva.` };
}

export async function excluirCategoria(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!id) return;

  const supabase = await createClient();

  // Categoria em uso não é apagada: seria produto órfão no catálogo.
  const { count } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("categoria", id);

  if (count && count > 0) {
    await supabase.from("categories").update({ ativo: false }).eq("id", id);
    revalidarLoja();
    revalidatePath("/admin/categorias");
    redirect("/admin/categorias?emuso=1");
  }

  await supabase.from("categories").delete().eq("id", id);
  revalidarLoja();
  revalidatePath("/admin/categorias");
  redirect("/admin/categorias?excluido=1");
}

/* ------------------------------------------------------------------ */
/* Textos do site                                                      */
/* ------------------------------------------------------------------ */

/** Salva um grupo de textos de uma vez. Campo vazio volta ao padrão. */
export async function salvarTextos(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const grupo = String(form.get("grupo") ?? "");
  const chaves = form.getAll("chave").map((c) => String(c));
  if (chaves.length === 0) return { erro: "Nada para salvar." };

  const supabase = await createClient();
  const guardar: { chave: string; valor: string }[] = [];
  const apagar: string[] = [];

  for (const chave of chaves) {
    if (!(chave in TEXTOS_PADRAO)) continue;
    const valor = String(form.get(`t:${chave}`) ?? "").trim();
    const padrao = TEXTOS_PADRAO[chave as TextKey];
    if (!valor || valor === padrao) apagar.push(chave);
    else guardar.push({ chave, valor });
  }

  if (guardar.length) {
    const { error } = await supabase
      .from("site_texts")
      .upsert(guardar, { onConflict: "chave" });
    if (error) return { erro: traduzir(error.message) };
  }
  if (apagar.length) {
    const { error } = await supabase
      .from("site_texts")
      .delete()
      .in("chave", apagar);
    if (error) return { erro: traduzir(error.message) };
  }

  revalidarLoja();
  revalidatePath("/admin/textos");
  return {
    ok: `${guardar.length + apagar.length} texto(s) salvos${grupo ? ` em "${grupo}"` : ""}. O site já está atualizado.`,
  };
}

/* ------------------------------------------------------------------ */
/* Perguntas frequentes                                                */
/* ------------------------------------------------------------------ */

export async function salvarPergunta(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const pergunta = String(form.get("pergunta") ?? "").trim();
  const resposta = String(form.get("resposta") ?? "").trim();
  if (!pergunta) return { erro: "Escreva a pergunta." };
  if (!resposta) return { erro: "Escreva a resposta." };

  const dados = {
    pergunta,
    resposta,
    ativo: form.get("ativo") === "on",
    ordem: Number(form.get("ordem") ?? 0) || 0,
  };

  const supabase = await createClient();
  const id = String(form.get("id") ?? "");
  const { error } = id
    ? await supabase.from("faqs").update(dados).eq("id", id)
    : await supabase.from("faqs").insert(dados);

  if (error) return { erro: traduzir(error.message) };

  revalidarLoja();
  revalidatePath("/admin/textos/perguntas");
  return { ok: "Pergunta salva." };
}

export async function excluirPergunta(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("faqs").delete().eq("id", id);
  revalidarLoja();
  revalidatePath("/admin/textos/perguntas");
}

/* ------------------------------------------------------------------ */
/* Depoimentos                                                         */
/* ------------------------------------------------------------------ */

export async function salvarDepoimento(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const nome = String(form.get("nome") ?? "").trim();
  const texto = String(form.get("texto") ?? "").trim();
  if (!nome) return { erro: "Diga quem escreveu." };
  if (!texto) return { erro: "Escreva o depoimento." };

  const dados = {
    nome,
    cidade: String(form.get("cidade") ?? "").trim(),
    texto,
    ativo: form.get("ativo") === "on",
    ordem: Number(form.get("ordem") ?? 0) || 0,
  };

  const supabase = await createClient();
  const id = String(form.get("id") ?? "");
  const { error } = id
    ? await supabase.from("depoimentos").update(dados).eq("id", id)
    : await supabase.from("depoimentos").insert(dados);

  if (error) return { erro: traduzir(error.message) };

  revalidarLoja();
  revalidatePath("/admin/textos/depoimentos");
  return { ok: "Depoimento salvo." };
}

export async function excluirDepoimento(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("depoimentos").delete().eq("id", id);
  revalidarLoja();
  revalidatePath("/admin/textos/depoimentos");
}

/* ------------------------------------------------------------------ */
/* Garantias (a faixa de selos)                                        */
/* ------------------------------------------------------------------ */

export async function salvarGarantia(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const texto = String(form.get("texto") ?? "").trim();
  if (!texto) return { erro: "Escreva a garantia." };

  const icone = String(form.get("icone") ?? "star");
  const dados = {
    texto,
    icone: ICONES_GARANTIA.some((i) => i.id === icone) ? icone : "star",
    ativo: form.get("ativo") === "on",
    ordem: Number(form.get("ordem") ?? 0) || 0,
  };

  const supabase = await createClient();
  const id = String(form.get("id") ?? "");
  const { error } = id
    ? await supabase.from("garantias").update(dados).eq("id", id)
    : await supabase.from("garantias").insert(dados);

  if (error) return { erro: traduzir(error.message) };

  revalidarLoja();
  revalidatePath("/admin/textos/garantias");
  return { ok: "Garantia salva." };
}

export async function excluirGarantia(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("garantias").delete().eq("id", id);
  revalidarLoja();
  revalidatePath("/admin/textos/garantias");
}

/* ------------------------------------------------------------------ */
/* Cancelar / estornar um pedido pelo painel                           */
/* ------------------------------------------------------------------ */

/**
 * Muda o estado do pedido à mão, para quando a InfinitePay não avisa —
 * por exemplo um estorno feito no app dela.
 *
 * Só restringe: aprovar continua sendo possível apenas pela confirmação
 * oficial no /payment_check. Aqui nada é liberado para o cliente.
 *
 * A permissão é conferida pela própria RLS: só admin enxerga um pedido
 * com o cliente da sessão. Se o select não achar, a ação não faz nada.
 */
export async function mudarEstadoDoPedido(form: FormData) {
  const id = String(form.get("id") ?? "");
  const novo = String(form.get("estado") ?? "");

  if (!id || !["cancelado", "estornado", "pendente"].includes(novo)) return;

  const { createAdminClient, temServiceRole } = await import(
    "@/lib/supabase/admin"
  );
  if (!temServiceRole()) return;

  // Confere a permissão com a sessão do vendedor: a RLS de orders só
  // devolve linha para quem é admin.
  const comSessao = await createClient();
  const { data: permitido } = await comSessao
    .from("orders")
    .select("id")
    .eq("id", id)
    .maybeSingle();

  if (!permitido) return;

  await createAdminClient()
    .from("orders")
    .update({ status: novo, updated_at: new Date().toISOString() })
    .eq("id", id);

  revalidarLoja();
  revalidatePath(`/admin/pagamentos/${id}`);
  revalidatePath("/admin/pagamentos");
}

/**
 * Confirma um pedido parado em pendente usando o /payment_check da
 * InfinitePay — o caminho que a própria documentação deles indica quando
 * o aviso se perde ("Confirme pelo /payment_check, com o transaction_nsu
 * e o slug do retorno ou do webhook").
 *
 * Isto NÃO é marcar como pago na mão. O vendedor só informa os dois
 * códigos da venda; quem decide se está pago é o servidor da InfinitePay,
 * e depois a função do banco, que confere o valor e baixa o estoque numa
 * transação única. Se a InfinitePay disser que não está pago, o pedido
 * continua pendente.
 */
export async function confirmarPedidoNaInfinitePay(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const id = String(form.get("id") ?? "");
  const transactionNsu = String(form.get("transaction_nsu") ?? "").trim();
  const slug = String(form.get("slug") ?? "").trim();

  if (!id) return { erro: "Pedido não informado." };
  if (!transactionNsu || !slug) {
    return { erro: "Preencha o ID da transação e o código da fatura." };
  }

  const { temServiceRole } = await import("@/lib/supabase/admin");
  if (!temServiceRole()) {
    return { erro: "O servidor está sem a chave do Supabase. Avise o suporte." };
  }

  // Permissão pela sessão do vendedor: a RLS de orders só devolve linha
  // para quem é admin. Sem isso, nada acontece.
  const comSessao = await createClient();
  const { data: pedido } = await comSessao
    .from("orders")
    .select("order_nsu,status")
    .eq("id", id)
    .maybeSingle();

  if (!pedido) return { erro: "Pedido não encontrado." };

  const { confirmarEAtualizar } = await import("@/lib/confirmacao");
  const resultado = await confirmarEAtualizar({
    orderNsu: String(pedido.order_nsu),
    transactionNsu,
    slug,
  });

  revalidarLoja();
  revalidatePath(`/admin/pagamentos/${id}`);
  revalidatePath("/admin/pagamentos");
  revalidatePath(`/pedido/${id}`);

  if (resultado.aprovado) {
    return {
      ok: resultado.jaProcessado
        ? "Este pedido já estava confirmado."
        : "Pagamento confirmado na InfinitePay. O pedido virou aprovado e o estoque foi baixado.",
    };
  }

  const motivos: Record<string, string> = {
    nao_confere:
      "A InfinitePay não reconheceu esses códigos. Confira se copiou o ID da transação e o código da fatura da venda certa.",
    nao_pago: "A InfinitePay respondeu que essa transação não está paga.",
    valor_divergente:
      "O valor pago não bate com o total do pedido. O pedido segue pendente.",
    erro_no_banco: "Deu erro ao gravar no banco. Tente de novo em instantes.",
  };

  return {
    erro:
      motivos[resultado.motivo ?? ""] ??
      `Não foi possível confirmar: ${resultado.motivo ?? "motivo desconhecido"}. O pedido segue pendente.`,
  };
}

/* ------------------------------------------------------------------ */
/* Cupons                                                              */
/* ------------------------------------------------------------------ */

export async function salvarCupom(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const codigo = String(form.get("codigo") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9-]{3,24}$/.test(codigo)) {
    return { erro: "O código usa de 3 a 24 letras, números ou hífen." };
  }

  const tipo = String(form.get("tipo") ?? "percentual");
  const valor = num(form.get("valor"));
  if (valor === null || valor <= 0) return { erro: "Informe o valor do desconto." };
  if (tipo === "percentual" && valor > 100) {
    return { erro: "O desconto em % não pode passar de 100." };
  }

  const validade = String(form.get("valido_ate") ?? "").trim();
  const usos = String(form.get("usos_max") ?? "").trim();

  const dados = {
    codigo,
    tipo,
    valor,
    minimo: Math.max(0, Math.round((num(form.get("minimo")) ?? 0) * 100)),
    usos_max: usos ? Math.max(1, Number(usos)) : null,
    valido_ate: validade ? new Date(`${validade}T23:59:59`).toISOString() : null,
    ativo: form.get("ativo") === "on",
  };

  const supabase = await createClient();
  const id = String(form.get("id") ?? "");
  const { error } = id
    ? await supabase.from("coupons").update(dados).eq("id", id)
    : await supabase.from("coupons").insert(dados);

  if (error) {
    return {
      erro: error.message.includes("duplicate")
        ? "Já existe um cupom com esse código."
        : traduzir(error.message),
    };
  }

  revalidarLoja();
  revalidatePath("/admin/cupons");
  return { ok: `Cupom ${codigo} salvo.` };
}

export async function excluirCupom(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("coupons").delete().eq("id", id);
  revalidatePath("/admin/cupons");
}

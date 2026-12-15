const TZ = "America/Sao_Paulo";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dataHora = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" });
const dataCurta = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" });

export function reais(v: number | null | undefined): string {
  return v === null || v === undefined || Number.isNaN(v) ? "—" : brl.format(v);
}

export function pct(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const sinal = v > 0 ? "+" : "";
  return `${sinal}${v.toFixed(1).replace(".", ",")}%`;
}

export function quando(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const dt = d instanceof Date ? d : new Date(d);
  return Number.isNaN(dt.getTime()) ? "—" : dataHora.format(dt);
}

export function diaCurto(d: Date | string): string {
  const dt = d instanceof Date ? d : new Date(`${d}T12:00:00-03:00`);
  return dataCurta.format(dt);
}

/** Só aceita http(s) para links vindos do banco (evita javascript: e afins). */
export function hrefSeguro(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

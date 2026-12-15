import { diaCurto, reais } from "@/lib/format";
import type { PontoDiario } from "@/lib/types";

const W = 640;
const H = 240;
const PAD = { t: 14, r: 72, b: 28, l: 56 };

export default function GraficoPreco({
  pontos, alvo, teto,
}: { pontos: PontoDiario[]; alvo: number | null; teto: number | null }) {
  if (pontos.length < 2) {
    return (
      <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
        {pontos.length === 0
          ? "Ainda não há leituras válidas para desenhar o gráfico."
          : "Só há um dia de leituras. O gráfico aparece a partir do segundo dia."}
      </p>
    );
  }

  const valores = [...pontos.flatMap((p) => [p.min, p.max]), ...(alvo ? [alvo] : []), ...(teto ? [teto] : [])];
  let lo = Math.min(...valores);
  let hi = Math.max(...valores);
  if (hi - lo < 0.01) { lo -= 1; hi += 1; }
  const folga = (hi - lo) * 0.08;
  lo -= folga; hi += folga;

  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (pontos.length === 1 ? 0 : (i / (pontos.length - 1)) * iw);
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * ih;

  const linha = pontos.map((p, i) => `${x(i).toFixed(1)},${y(p.media).toFixed(1)}`).join(" ");
  const faixa =
    pontos.map((p, i) => `${x(i).toFixed(1)},${y(p.max).toFixed(1)}`).join(" ") + " " +
    [...pontos].reverse().map((p, i) => `${x(pontos.length - 1 - i).toFixed(1)},${y(p.min).toFixed(1)}`).join(" ");

  const resumo = `Preço médio diário de ${reais(Math.min(...pontos.map((p) => p.media)))} a ${reais(Math.max(...pontos.map((p) => p.media)))} entre ${diaCurto(pontos[0].dia)} e ${diaCurto(pontos[pontos.length - 1].dia)}.`;

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={resumo} className="h-auto w-full">
        <rect x={PAD.l} y={PAD.t} width={iw} height={ih} fill="#f8fafc" stroke="#e2e8f0" />
        <polygon points={faixa} fill="#99f6e4" opacity="0.45" />
        {alvo !== null && (
          <g>
            <line x1={PAD.l} x2={PAD.l + iw} y1={y(alvo)} y2={y(alvo)} stroke="#047857" strokeDasharray="5 4" />
            <text x={PAD.l + iw + 4} y={y(alvo) + 4} fontSize="11" fill="#047857">Meta {reais(alvo)}</text>
          </g>
        )}
        {teto !== null && (
          <g>
            <line x1={PAD.l} x2={PAD.l + iw} y1={y(teto)} y2={y(teto)} stroke="#b91c1c" strokeDasharray="5 4" />
            <text x={PAD.l + iw + 4} y={y(teto) + 4} fontSize="11" fill="#b91c1c">Teto {reais(teto)}</text>
          </g>
        )}
        <polyline points={linha} fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinejoin="round" />
        {pontos.map((p, i) => (
          <circle key={p.dia} cx={x(i)} cy={y(p.media)} r="3" fill="#0f766e">
            <title>{`${diaCurto(p.dia)}: média ${reais(p.media)} (mín ${reais(p.min)}, máx ${reais(p.max)}, ${p.leituras} leituras)`}</title>
          </circle>
        ))}
        <text x={PAD.l - 6} y={PAD.t + 10} fontSize="11" textAnchor="end" fill="#475569">{reais(hi)}</text>
        <text x={PAD.l - 6} y={PAD.t + ih} fontSize="11" textAnchor="end" fill="#475569">{reais(lo)}</text>
        <text x={PAD.l} y={H - 8} fontSize="11" fill="#475569">{diaCurto(pontos[0].dia)}</text>
        <text x={PAD.l + iw} y={H - 8} fontSize="11" textAnchor="end" fill="#475569">{diaCurto(pontos[pontos.length - 1].dia)}</text>
      </svg>
      <figcaption className="mt-1 text-xs text-slate-600">
        Linha: média diária. Faixa: do menor ao maior preço do dia. Últimos 90 dias.
      </figcaption>
    </figure>
  );
}

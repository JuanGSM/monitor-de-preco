"use client";

export default function BotaoConfirmar({
  rotulo, mensagem, className,
}: { rotulo: string; mensagem: string; className?: string }) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(ev) => {
        if (!window.confirm(mensagem)) ev.preventDefault();
      }}
    >
      {rotulo}
    </button>
  );
}

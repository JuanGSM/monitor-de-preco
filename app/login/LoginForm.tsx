"use client";

import { useActionState } from "react";
import { entrar, type LoginState } from "./actions";

export default function LoginForm() {
  const [state, action, pendente] = useActionState<LoginState, FormData>(entrar, {});
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="senha" className="mb-1 block text-sm font-medium text-slate-700">
          Senha
        </label>
        <input
          id="senha"
          name="senha"
          type="password"
          required
          autoFocus
          autoComplete="current-password"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
        />
      </div>
      {state.erro && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {state.erro}
        </p>
      )}
      <button
        type="submit"
        disabled={pendente}
        className="w-full rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
      >
        {pendente ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}

import type { Metadata } from "next";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <h1 className="mb-1 text-2xl font-bold">Monitor de Preços</h1>
      <p className="mb-6 text-sm text-slate-600">Acesso restrito. Informe a senha.</p>
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <LoginForm />
      </div>
    </main>
  );
}

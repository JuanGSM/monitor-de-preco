"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_NAME, SESSION_SECONDS, criarSessao, senhaConfere } from "@/lib/auth";

export interface LoginState {
  erro?: string;
}

export async function entrar(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const secret = process.env.AUTH_SECRET;
  const senha = process.env.APP_PASSWORD;
  if (!secret || !senha) {
    return { erro: "O servidor não tem APP_PASSWORD e AUTH_SECRET configurados." };
  }
  const digitada = String(formData.get("senha") ?? "");
  if (!(await senhaConfere(digitada, senha))) {
    await new Promise((r) => setTimeout(r, 600)); // freia tentativas em sequência
    return { erro: "Senha incorreta." };
  }
  const jar = await cookies();
  jar.set(COOKIE_NAME, await criarSessao(secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  redirect("/");
}

export async function sair(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
  redirect("/login");
}

import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, sessaoValida } from "@/lib/auth";

// Barreira de acesso: sem sessão válida, tudo (páginas e ações) vai para /login.
export async function proxy(req: NextRequest) {
  const autenticado = await sessaoValida(req.cookies.get(COOKIE_NAME)?.value, process.env.AUTH_SECRET);
  const { pathname } = req.nextUrl;

  if (pathname === "/login") {
    return autenticado ? NextResponse.redirect(new URL("/", req.url)) : NextResponse.next();
  }
  if (!autenticado) {
    // 303 faz o navegador seguir com GET, inclusive depois de um POST de ação
    return NextResponse.redirect(new URL("/login", req.url), 303);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"],
};

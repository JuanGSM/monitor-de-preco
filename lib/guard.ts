import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_NAME, sessaoValida } from "./auth";

/** Defesa em profundidade: toda ação e página protegida confere a sessão, além do proxy. */
export async function exigirSessao(): Promise<void> {
  const jar = await cookies();
  if (!(await sessaoValida(jar.get(COOKIE_NAME)?.value, process.env.AUTH_SECRET))) {
    redirect("/login");
  }
}

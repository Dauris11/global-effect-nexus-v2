import { crearClienteServidor } from "@/lib/supabase/server";

import type { Identidad } from "./nucleo";

/**
 * La cuenta de Google con la que alguien acaba de entrar, aunque no sea usuario del portal. Se pregunta a Supabase (y no
 * al token) porque aquí importa el proveedor: solo Google responde de que el correo es suyo.
 */
export async function identidadDeGoogle(): Promise<Identidad | null> {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getUser();
  const u = data.user;

  return u?.email && u.email_confirmed_at && u.identities?.some((i) => i.provider === "google") ? { id: u.id, email: u.email.toLowerCase() } : null;
}

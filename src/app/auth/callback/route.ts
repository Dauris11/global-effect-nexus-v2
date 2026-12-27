import { NextResponse, type NextRequest } from "next/server";

import { obtenerUsuarioActual } from "@/lib/auth";
import { destinoSeguro } from "@/lib/destino-seguro";
import { PORTAL_POR_ROL } from "@/lib/rbac";
import { tokenDeRuta } from "@/lib/registro-grupo";
import { crearClienteServidor } from "@/lib/supabase/server";
import { ponerIdiomaDeLaCuenta } from "@/server/auth/idioma";
import { motivoSinAcceso } from "@/server/auth/sin-acceso";
import { grupoDelEnlace } from "@/server/registro/consultas";

/**
 * Vuelta de OAuth: canjea el código por una sesión.
 *
 * Vive fuera de `[locale]` a propósito. La URL de retorno se registra en la
 * consola de Supabase y debe ser una sola y estable; si llevara prefijo de
 * idioma habría que registrar una por idioma.
 *
 * Igual que el login por contraseña, autenticarse no basta: sin fila en
 * `usuario` se cierra la sesión y se vuelve al login con el aviso.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const destinoPedido = searchParams.get("next");

  // Se entró desde la app de escritorio: el código se canjea allí, donde quedó su verificador, y no en este navegador.
  if (searchParams.get("app") === "1") {
    const vuelta = new URLSearchParams();
    if (code) vuelta.set("code", code);
    if (code && destinoPedido) vuelta.set("next", destinoPedido);

    return NextResponse.redirect(`${origin}/abrir-app?${vuelta}`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  const usuario = await obtenerUsuarioActual();

  if (!usuario) {
    // Ya autenticó con Google, así que aquí sí se puede decir por qué no entra.
    const { data } = await supabase.auth.getUser();
    const motivo = data.user ? await motivoSinAcceso(data.user.id) : "notRegistered";

    // Se está registrando con el enlace de su grupo (0245): conserva la sesión, que sin fila en `usuario` no abre nada, y
    // vuelve a la página a dar su nombre y su cédula, o a ver que falta la aprobación.
    const token = motivo === "notRegistered" || motivo === "pendingApproval" ? tokenDeRuta(destinoPedido) : null;

    if (token && (await grupoDelEnlace(token))) return NextResponse.redirect(`${origin}/registro/${token}`);

    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=${motivo}`);
  }

  // Ya tiene cuenta: el enlace de registro no es para esta persona.
  const pedido = tokenDeRuta(destinoPedido) ? null : destinoPedido;

  // `destinoSeguro` descarta todo lo que no sea una ruta interna (`https://otro-sitio`, `//host`):
  // sin eso el callback sería un salto abierto a cualquier dominio. Sin `next`, el portal del rol.
  const destino = destinoSeguro(pedido, PORTAL_POR_ROL[usuario.rol]);

  // La ruta va sin prefijo: el proxy la lleva al idioma de esta cookie.
  await ponerIdiomaDeLaCuenta(usuario.realId);

  return NextResponse.redirect(`${origin}${destino}`);
}

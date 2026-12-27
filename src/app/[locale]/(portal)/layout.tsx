import type { Metadata } from "next";
import { after } from "next/server";
import { Suspense } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { WidgetFlotanteIADiferido } from "@/components/ia/widget-flotante-ia-diferido";
import { AppShell } from "@/components/layout/app-shell";
import { AvisoSuplantacion } from "@/components/layout/aviso-suplantacion";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { programarDespachoPush } from "@/server/push/despacho";
import { fechaConHora } from "@/lib/fechas";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import { marcarPresencia } from "@/server/auditoria/actividad";
import { cerrarSesion } from "@/server/auth/acciones";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { ventanaVigente } from "@/server/global360/consultas";
import { misNotificaciones } from "@/server/notificaciones/consultas";
import { configDelAgente } from "@/server/ia/agente";
import { impersonationWriteActivo } from "@/server/parametros/tecnicos";
import { prioridadesDe } from "@/server/prioridades/motor";
import { avisoRecorrido } from "@/server/recorrido/consultas";
import { cuantasPorAtender } from "@/server/solicitudes/consultas";

/** Todo el portal exige sesión: nada de esto debe aparecer en un buscador. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Puerta de todas las pantallas internas.
 *
 * Aquí es donde se decide quién entra, no en el proxy: `requerirUsuario`
 * comprueba la sesión de Supabase contra la tabla `usuario` en cada petición,
 * así que una cuenta desactivada pierde el acceso al instante y no cuando
 * caduque su token.
 *
 * Cada portal restringe además su propio rol con `requerirRol`.
 */
export default async function LayoutPortal({
  children,
}: {
  children: React.ReactNode;
}) {
  const usuario = await requerirUsuario();

  // Presencia: «última vez que estuvo» para la pantalla de actividad. Escribe
  // como mucho cada cinco minutos por persona, y no espera: no hay por qué
  // retrasar una pantalla por anotar que alguien la abrió.
  // Después de responder: así no ocupa una conexión mientras se arma la página.
  after(() => marcarPresencia(usuario.id));

  // El menú ya no se configura aparte: sale de los permisos que declara cada
  // entrada de `nav.ts`. El botón del asistente sigue la misma regla: sin
  // `ia.usar` el servidor rechaza cada mensaje, y ofrecerlo sería ofrecer algo
  // que no funciona.
  const asistenteVisible = usuarioTienePermiso(usuario, "ia.usar");

  // Distintivos del menú (lo vencido de mi lista y las solicitudes que me tocan) y la campana: van SIN `await`.
  // Son lo más lento del armazón (el motor de prioridades recorre todos sus proveedores) y nada del menú ni de
  // la página depende de ellos, así que el armazón se pinta ya y cada número aparece cuando llega, en su propio
  // `Suspense` (`components/layout/diferido.tsx`). Cada promesa se resuelve SIEMPRE: una falla deja el
  // distintivo sin número o la campana vacía, nunca un error en la página.
  const insignias = Promise.all([
    prioridadesDe(usuario).then((l) => l.grupos.vencido.length).catch(() => 0),
    cuantasPorAtender(usuario).catch(() => 0),
  ]).then(([vencidos, solicitudes]) => ({ vencidos, solicitudes }));
  // Una consulta para la lista y el contador, con la hora ya formateada (el navegador no recibe `date-fns` por
  // una campana): al cliente solo llega texto y números.
  const campana = misNotificaciones(usuario.id, 8)
    .then((filas) => ({
      avisos: filas.map((fila) => ({
        id: fila.id,
        titulo: fila.titulo,
        mensaje: fila.mensaje,
        tipo: fila.tipo,
        leida: fila.leida,
        enlace: fila.enlace,
        cuando: fechaConHora(fila.created_at, null, usuario.idioma),
      })),
      sinLeer: filas[0]?.sin_leer ?? 0,
    }))
    .catch(() => ({ avisos: [], sinLeer: 0 }));

  // «Eres nuevo: mira el recorrido», o «tienes algo nuevo» si le dieron un permiso. Tampoco frena el armazón.
  const recorrido = avisoRecorrido(usuario).catch(() => null);

  // Esto sí se espera, y A LA VEZ: decide cómo sale el armazón en el primer pintado (pestañas del menú, aviso
  // de la cabecera, franja de suplantación, textos), y pintarlo después haría saltar la pantalla.
  const [configAgente, ventanaEstudiante, escrituraSuplantada, mensajes] = await Promise.all([
    asistenteVisible ? configDelAgente(usuario.rol).catch(() => null) : Promise.resolve(null),
    usuario.rol === "estudiante" ? ventanaVigente() : Promise.resolve(null),
    // Solo mientras un developer actúa como otra persona: la barra de arriba dice si lo que haga se guardará.
    usuario.suplantando ? impersonationWriteActivo() : Promise.resolve(false),
    // El juego base de textos para los clientes del portal: el layout raíz solo manda el de las rutas públicas.
    mensajesCliente(),
  ]);
  const puedeAccionarIA =
    asistenteVisible &&
    usuarioTienePermiso(usuario, "ia.acciones") &&
    (configAgente?.permiteAcciones ?? usuario.rol !== "estudiante");

  // Mostrar aviso de prematrícula a todo rol estudiante (incluido «Ver como»).
  let aviso: { texto: string; href: string } | null = null;
  const rutasOcultas: string[] = [];

  if (usuario.rol === "estudiante") {
    const ventana = ventanaEstudiante;

    // La pestaña Prematrícula solo existe mientras la ventana está ABIERTA (pedido de la Fundación).
    if (!ventana?.abierta) rutasOcultas.push("/portal/estudiante/prematricula");

    if (ventana) {
      const t = await getTranslations("global360");
      const corta = (iso: string) =>
        `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;

      aviso = {
        texto: `${ventana.abierta ? t("windowOpen") : t("windowSoon")} · ${t(
          "windowFrom",
          {
            abre: corta(ventana.abre),
            cierra: corta(ventana.cierra),
          },
        )}`,
        href: "/portal/estudiante/prematricula",
      };
    }
  }

  // La verificación en dos pasos sin activar ya no va en esta barra (se cortaba): es una prioridad del Inicio
  // (`providers/seguridad.ts`) y un banner descartable en Mi perfil.

  // Push de lo urgente: lo dispara la actividad del portal (como mucho una vez por minuto, ver `despacho.ts`).
  programarDespachoPush();

  return (
    <NextIntlClientProvider messages={mensajes}>
      <AppShell
        rol={usuario.rol}
        rolReal={usuario.rolReal}
        suplantando={usuario.suplantando}
        escrituraSuplantada={escrituraSuplantada}
        nombre={usuario.nombre}
        // La URL se firma aquí, en el servidor: el armazón es cliente y no tiene
        // por qué saber en qué bucket vive la foto.
        foto={urlDeAvatar(usuario.fotoUrl)}
        aviso={aviso}
        campana={campana}
        permisos={usuario.permisos}
        insignias={insignias}
        recorrido={recorrido}
        rutasOcultas={rutasOcultas}
        cerrarSesion={cerrarSesion}
        conAsistente={asistenteVisible}
      >
        {children}
        {usuario.suplantando && (
          <Suspense fallback={null}>
            <AvisoSuplantacion nombre={usuario.nombre} />
          </Suspense>
        )}
        {asistenteVisible && (
          <WidgetFlotanteIADiferido
            usuario={{
              id: usuario.id,
              nombre: usuario.nombre,
              rol: usuario.rol,
              idioma: usuario.idioma,
              puedeAccionar: puedeAccionarIA,
              permisos: usuario.permisos,
            }}
          />
        )}
      </AppShell>
    </NextIntlClientProvider>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { WidgetFlotanteIA } from "@/components/ia/widget-flotante-ia";
import { AppShell } from "@/components/layout/app-shell";
import { AvisoSuplantacion } from "@/components/layout/aviso-suplantacion";
import { requerirUsuario } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { exigeSegundoPaso } from "@/lib/segundo-paso";
import { metodoDe } from "@/server/auth/segundo-paso";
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
  void marcarPresencia(usuario.id);

  // El menú ya no se configura aparte: sale de los permisos que declara cada
  // entrada de `nav.ts`. El botón del asistente sigue la misma regla: sin
  // `ia.usar` el servidor rechaza cada mensaje, y ofrecerlo sería ofrecer algo
  // que no funciona.
  const asistenteVisible = usuarioTienePermiso(usuario, "ia.usar");

  // Distintivos del menú: lo vencido de mi lista (Inicio) y las solicitudes que me tocan. Una falla aquí no
  // debe tumbar la página: sin número, el menú sale igual.
  const [vencidas, porAtender, configAgente] = await Promise.all([
    prioridadesDe(usuario).then((l) => l.grupos.vencido.length).catch(() => 0),
    cuantasPorAtender(usuario).catch(() => 0),
    asistenteVisible ? configDelAgente(usuario.rol).catch(() => null) : Promise.resolve(null),
  ]);
  const puedeAccionarIA =
    asistenteVisible &&
    usuarioTienePermiso(usuario, "ia.acciones") &&
    (configAgente?.permiteAcciones ?? usuario.rol !== "estudiante");

  // Mostrar aviso de prematrícula a todo rol estudiante (incluido «Ver como»).
  let aviso: { texto: string; href: string } | null = null;
  const rutasOcultas: string[] = [];

  if (usuario.rol === "estudiante") {
    const ventana = await ventanaVigente();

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

  /*
   * Los avisos de la campana. Una sola consulta para la lista y el contador
   * (ver su cabecera), y se pide aquí porque la campana vive en el armazón: en
   * la página no serviría, habría que repetirla en las cuarenta y cuatro.
   *
   * La hora se formatea en el servidor y viaja como cadena, igual que el aviso
   * de prematrícula: así el navegador no recibe `date-fns` ni el diccionario de
   * fechas por una campana.
   */
  const avisos = await misNotificaciones(usuario.id, 8);

  // Solo importa mientras un developer actúa como otra persona: la barra de arriba cambia su texto si lo que
  // haga se va a guardar (`tecnico.impersonation_write`) en vez de bloquearse.
  const escrituraSuplantada = usuario.suplantando && (await impersonationWriteActivo());

  // Verificación en dos pasos sin activar (owner, developer, contabilidad): aviso, nunca bloqueo.
  if (!aviso && exigeSegundoPaso(usuario.rolReal) && !(await metodoDe(usuario.realId))) {
    const t2 = await getTranslations("segundoPaso");

    aviso = { texto: t2("avisoActivar"), href: "/configuracion/perfil" };
  }

  // Push de lo urgente: lo dispara la actividad del portal (como mucho una vez por minuto, ver `despacho.ts`).
  programarDespachoPush();

  return (
    <>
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
        avisos={avisos.map((fila) => ({
          id: fila.id,
          titulo: fila.titulo,
          mensaje: fila.mensaje,
          tipo: fila.tipo,
          leida: fila.leida,
          enlace: fila.enlace,
          cuando: fechaConHora(fila.created_at, null, usuario.idioma),
        }))}
        sinLeer={avisos[0]?.sin_leer ?? 0}
        permisos={usuario.permisos}
        insignias={{ vencidos: vencidas, solicitudes: porAtender }}
        rutasOcultas={rutasOcultas}
        cerrarSesion={cerrarSesion}
      >
        {children}
        {usuario.suplantando && (
          <Suspense fallback={null}>
            <AvisoSuplantacion nombre={usuario.nombre} />
          </Suspense>
        )}
        {asistenteVisible && (
          <WidgetFlotanteIA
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
    </>
  );
}

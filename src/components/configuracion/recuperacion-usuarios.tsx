"use client";

import { Mail, Search } from "@/components/ui/icon";
import { useTranslations } from "next-intl";
import { useActionState, useMemo, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_LABEL } from "@/lib/roles";
import { enviarCorreoRecuperacion, type EstadoRecuperacion } from "@/server/personal/acciones";
import type { UsuarioRecuperacion } from "@/server/personal/consultas";

/**
 * Envío directo de correo de recuperación de contraseña desde Configuración a
 * cualquier usuario activo (personal o estudiante con acceso habilitado).
 */
export function RecuperacionUsuarios({
  usuarios,
}: {
  usuarios: readonly UsuarioRecuperacion[];
}) {
  const t = useTranslations("settings.recovery");
  const tRaiz = useTranslations();
  const [busqueda, setBusqueda] = useState("");
  const [seleccionado, setSeleccionado] = useState<string>(usuarios[0]?.id ?? "");
  const [estado, enviar, enviando] = useActionState<EstadoRecuperacion, FormData>(
    enviarCorreoRecuperacion,
    { estado: "inicial" },
  );

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return usuarios;
    return usuarios.filter(
      (u) => u.nombre.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
    );
  }, [usuarios, busqueda]);

  const valorSelect = filtrados.some((u) => u.id === seleccionado)
    ? seleccionado
    : filtrados[0]?.id ?? "";

  const mensajeError =
    estado.estado === "sin_acceso"
      ? t("errNoAccess")
      : estado.estado === "solo_developer"
        ? t("errDeveloper")
        : estado.estado === "solo_contable" || estado.estado === "solo_owner"
          ? tRaiz(estado.estado === "solo_contable" ? "staff.errAccountantOnly" : "staff.errOwnerOnly")
        : estado.estado !== "inicial" && estado.estado !== "ok"
          ? t("errGeneric")
          : null;

  return (
    <Card>
      <CardContent className="space-y-4 pt-5">
        <div className="space-y-1">
          <h2 className="text-section font-semibold text-tinta">{t("title")}</h2>
          <p className="text-meta">{t("hint")}</p>
        </div>

        <div className="relative">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="h-10 pl-9"
          />
        </div>

        <form action={enviar} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="recuperacion-usuario">{t("userLabel")}</Label>
            <select
              id="recuperacion-usuario"
              name="id"
              value={valorSelect}
              onChange={(e) => setSeleccionado(e.target.value)}
              disabled={filtrados.length === 0 || enviando}
              required
              className="campo w-full"
            >
              {filtrados.length === 0 ? (
                <option value="">{t("empty")}</option>
              ) : (
                filtrados.map((u) => {
                  const rolTexto = u.rol in ROLE_LABEL ? tRaiz(ROLE_LABEL[u.rol as keyof typeof ROLE_LABEL]) : u.rol;
                  return (
                    <option key={u.id} value={u.id}>
                      {u.nombre} — {u.email} ({rolTexto})
                    </option>
                  );
                })
              )}
            </select>
          </div>

          {estado.estado === "ok" && estado.correo && (
            <Alert variant="info">
              <p>{t("sent", { email: estado.correo })}</p>
            </Alert>
          )}

          {mensajeError && (
            <Alert variant="danger">
              <p>{mensajeError}</p>
            </Alert>
          )}

          <Button type="submit" cargando={enviando} disabled={!valorSelect}>
            <Mail className="size-4" aria-hidden />
            {enviando ? t("sending") : t("send")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  GraduationCap,
  KeyRound,
  Loader2,
  Mail,
  Pencil,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { RolBadge } from "@/components/app/rol-badge";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import type { Rol } from "@/lib/rbac";
import { ROLE_LABEL } from "@/lib/roles";
import {
  alternarCuenta,
  cambiarRol,
  crearCuenta,
  editarCuenta,
  eliminarCuenta,
  enviarCorreoRecuperacion,
  reiniciarAcceso,
  type EstadoCuenta,
  type EstadoRecuperacion,
} from "@/server/personal/acciones";
import type { PersonaDelEquipo } from "@/server/personal/consultas";

/**
 * Clave de `staff.*` con el mensaje de un estado de error, o `null` si no hay nada que avisar. Una sola tabla para
 * el alta, edición, borrado y botones de cuenta: las reglas de roles suenan igual en todos los formularios.
 */
function claveDeError(estado: EstadoCuenta["estado"]): string | null {
  switch (estado) {
    case "inicial":
    case "ok":
      return null;
    case "no_permitido":
      return "cannotSelf";
    case "no_encontrada":
      return "errNotFound";
    case "solo_developer":
      return "errDeveloperOnly";
    case "solo_owner":
      return "errOwnerOnly";
    case "ultimo_owner":
      return "errLastOwner";
    case "tiene_historial":
      return "errHasHistory";
    case "correo_invalido":
      return "errEmail";
    case "correo_repetido":
      return "errRepeated";
    case "nombre_vacio":
      return "errName";
    case "rol_invalido":
      return "errRole";
    case "motivo_vacio":
      return "errReason";
    default:
      return "errGeneric";
  }
}

/** Tarjeta de cuenta para el detalle de una persona (`/configuracion/usuarios/[id]`). */
export function FilaCuenta({
  persona,
  roles,
  esYo,
}: {
  persona: PersonaDelEquipo;
  roles: readonly Rol[];
  esYo: boolean;
}) {
  const t = useTranslations("staff");
  const tRaiz = useTranslations();
  const router = useRouter();
  const [estadoRol, cambiar, cambiando] = useActionState<EstadoCuenta, FormData>(
    cambiarRol,
    { estado: "inicial" },
  );
  const claveError = claveDeError(estadoRol.estado);
  const rolEditable = (roles as readonly string[]).includes(persona.rol);

  useEffect(() => {
    if (estadoRol.estado === "ok") {
      router.refresh();
    }
  }, [estadoRol.estado, router]);

  return (
    <Card className="border-linea bg-card">
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-semibold text-tinta">{persona.nombre}</p>
              <StatusBadge status={persona.estado_cuenta} />
              {persona.tipo !== "interno" && (
                <Badge variant="secondary" className="text-[11px]">
                  {t(`kind.${persona.tipo}`)}
                </Badge>
              )}
              {!persona.puede_entrar && (
                <Badge variant="secondary" className="text-[11px]">
                  {t("cannotEnter")}
                </Badge>
              )}
            </div>
            <p className="text-meta">{persona.email}</p>
            <p className="text-meta">
              {t("fieldLanguage")}: {persona.idioma === "en" ? t("langEn") : t("langEs")}
              {persona.tareas_abiertas > 0 && ` · ${t("column.load")}: ${persona.tareas_abiertas}`}
            </p>
            {persona.descripcion && (
              <p className="pt-1 text-sm text-tinta-2">{persona.descripcion}</p>
            )}
            {!persona.activo && persona.suspendido_motivo && (
              <p className="pt-1 text-sm text-tinta-2">
                {t("suspendedBy", {
                  reason: persona.suspendido_motivo,
                  by: persona.suspendido_por ?? "—",
                  date: persona.suspendido_en?.slice(0, 10) ?? "—",
                })}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {esYo || !rolEditable ? (
              <RolBadge rol={persona.rol} />
            ) : (
              <form action={cambiar} className="flex items-center gap-1.5">
                <input type="hidden" name="id" value={persona.id} />
                <select
                  name="rol"
                  defaultValue={persona.rol}
                  onChange={(evento) => evento.currentTarget.form?.requestSubmit()}
                  disabled={cambiando}
                  aria-label={t("changeRole")}
                  className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 rounded-campo border bg-card px-2.5 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
                >
                  {roles.map((rol) => (
                    <option key={rol} value={rol}>
                      {tRaiz(ROLE_LABEL[rol])}
                    </option>
                  ))}
                </select>
                {cambiando && <Loader2 className="size-4 animate-spin" />}
              </form>
            )}

            <AccionesFilaPersonal persona={persona} roles={roles} esYo={esYo} alEliminarRedirigir />
          </div>
        </div>

        {claveError && <Alert variant="danger">{t(claveError)}</Alert>}
      </CardContent>
    </Card>
  );
}

/**
 * Acciones CRUD por persona (fila de la tabla o cabecera de detalle):
 *   - Editar en panel lateral (nombre, correo, rol, idioma, estado, descripción)
 *   - Activar / desactivar con confirmación en modal
 *   - Enviar enlace de recuperación por correo
 *   - Reiniciar contraseña temporal con entrega en modal
 *   - Eliminar cuenta (o desactivar en su lugar si tiene historial operativo)
 */
export function AccionesFilaPersonal({
  persona,
  roles,
  esYo,
  alEliminarRedirigir = false,
}: {
  persona: PersonaDelEquipo;
  roles: readonly Rol[];
  esYo: boolean;
  alEliminarRedirigir?: boolean;
}) {
  const t = useTranslations("staff");
  const router = useRouter();
  const avisar = useToast();
  // Las cuentas de estudiantes (becados y externos) se suspenden, reactivan y reinician aquí, pero su rol no
  // cambia: el becado lo recibe desde su expediente y el externo se crea como tal.
  const rolEditable =
    (roles as readonly string[]).includes(persona.rol) || persona.rol === "estudiante";

  const [sheetEditar, setSheetEditar] = useState(false);
  const [dialogEstado, setDialogEstado] = useState(false);
  const [dialogReinicio, setDialogReinicio] = useState(false);
  const [dialogEliminar, setDialogEliminar] = useState(false);
  const [copiada, setCopiada] = useState(false);

  const [resEstado, enviarEstado, enviandoEstado] = useActionState<EstadoCuenta, FormData>(
    async (prev, fd) => {
      const res = await alternarCuenta(prev, fd);
      if (res.estado === "ok") {
        setDialogEstado(false);
        setDialogEliminar(false);
        avisar({ titulo: persona.activo ? t("deactivated") : t("activated") });
        router.refresh();
      }
      return res;
    },
    { estado: "inicial" },
  );
  const [resReinicio, enviarReinicio, enviandoReinicio] = useActionState<EstadoCuenta, FormData>(
    reiniciarAcceso,
    { estado: "inicial" },
  );
  const [resEliminar, enviarEliminar, enviandoEliminar] = useActionState<EstadoCuenta, FormData>(
    async (prev, fd) => {
      const res = await eliminarCuenta(prev, fd);
      if (res.estado === "ok") {
        setDialogEliminar(false);
        avisar({ titulo: t("deleted") });
        if (alEliminarRedirigir) {
          router.push("/configuracion/usuarios");
        } else {
          router.refresh();
        }
      }
      return res;
    },
    { estado: "inicial" },
  );

  const errorEstado = claveDeError(resEstado.estado);
  const errorReinicio = claveDeError(resReinicio.estado);
  const errorEliminar = claveDeError(resEliminar.estado);

  return (
    <>
      <div className="inline-flex items-center justify-end gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title={t("edit")}
          aria-label={t("edit")}
          onClick={() => setSheetEditar(true)}
        >
          <Pencil className="size-4" aria-hidden />
        </Button>

        {!esYo && rolEditable && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title={persona.activo ? t("deactivate") : t("activate")}
            aria-label={persona.activo ? t("deactivate") : t("activate")}
            onClick={() => setDialogEstado(true)}
          >
            {persona.activo ? (
              <UserMinus className="size-4" aria-hidden />
            ) : (
              <UserPlus className="size-4" aria-hidden />
            )}
          </Button>
        )}

        {!esYo && persona.activo && persona.puede_entrar && rolEditable && (
          <>
            <BotonEnviarRecuperacion id={persona.id} soloIcono />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title={t("resetAccess")}
              aria-label={t("resetAccess")}
              onClick={() => {
                setCopiada(false);
                setDialogReinicio(true);
              }}
            >
              <KeyRound className="size-4" aria-hidden />
            </Button>
          </>
        )}

        {!esYo && rolEditable && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title={t("delete")}
            aria-label={t("delete")}
            className="text-tinta-2 hover:text-status-danger-fg"
            onClick={() => setDialogEliminar(true)}
          >
            <Trash2 className="size-4" aria-hidden />
          </Button>
        )}
      </div>

      {/* Panel lateral de edición completa */}
      <Sheet open={sheetEditar} onOpenChange={setSheetEditar}>
        <SheetContent className="sm:w-[580px] sm:max-w-[620px]">
          <div className="space-y-1 border-b border-linea px-6 pt-6 pb-4 pr-16">
            <SheetTitle className="text-section">{t("edit")}</SheetTitle>
            <SheetDescription className="text-meta">{t("editHint")}</SheetDescription>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <FormularioEdicionCuenta
              persona={persona}
              roles={roles}
              esYo={esYo}
              alCerrar={() => setSheetEditar(false)}
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* Modal confirmar activar/desactivar */}
      <Dialog open={dialogEstado} onOpenChange={setDialogEstado}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {persona.activo ? t("confirmDeactivateTitle") : t("confirmActivateTitle")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-tinta-2">
              {persona.activo
                ? t("confirmDeactivateBody", { name: persona.nombre })
                : t("confirmActivateBody", { name: persona.nombre })}
            </p>
            {errorEstado && <Alert variant="danger">{t(errorEstado)}</Alert>}
          </div>
          <form action={enviarEstado} className="space-y-4">
            <input type="hidden" name="id" value={persona.id} />
            <input type="hidden" name="activar" value={persona.activo ? "0" : "1"} />
            {persona.activo && (
              <div className="space-y-1.5">
                <Label htmlFor={`motivo-${persona.id}`}>{t("fieldReason")}</Label>
                <Textarea
                  id={`motivo-${persona.id}`}
                  name="motivo"
                  required
                  minLength={3}
                  maxLength={500}
                  placeholder={t("fieldReasonPlaceholder")}
                  className="min-h-20"
                  aria-invalid={resEstado.estado === "motivo_vacio" || undefined}
                />
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDialogEstado(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" cargando={enviandoEstado}>
                {persona.activo ? t("deactivate") : t("activate")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal reiniciar contraseña temporal */}
      <Dialog open={dialogReinicio} onOpenChange={setDialogReinicio}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("confirmResetTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {resReinicio.estado === "ok" && resReinicio.contrasena ? (
              <div className="space-y-3 rounded-xl border border-marca-500/30 bg-marca-500/5 p-4">
                <p className="text-sm font-semibold text-tinta">{t("passwordTitle")}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded-lg bg-card px-3 py-2 font-mono text-sm font-semibold tracking-wider text-tinta">
                    {resReinicio.contrasena}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(resReinicio.contrasena!).then(
                        () => setCopiada(true),
                        () => setCopiada(false),
                      );
                    }}
                  >
                    {copiada ? <Check className="size-4" /> : <Copy className="size-4" />}
                    {copiada ? t("copied") : t("copy")}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-tinta-2">
                {t("confirmResetBody", { name: persona.nombre, email: persona.email })}
              </p>
            )}
            {errorReinicio && <Alert variant="danger">{t(errorReinicio)}</Alert>}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setDialogReinicio(false)}>
              {resReinicio.estado === "ok" ? t("done") : t("cancel")}
            </Button>
            {!(resReinicio.estado === "ok" && resReinicio.contrasena) && (
              <form action={enviarReinicio}>
                <input type="hidden" name="id" value={persona.id} />
                <Button type="submit" cargando={enviandoReinicio}>
                  {t("confirmResetBtn")}
                </Button>
              </form>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal confirmar eliminación permanente */}
      <Dialog open={dialogEliminar} onOpenChange={setDialogEliminar}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("confirmDeleteTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-tinta-2">
              {t("confirmDeleteBody", { name: persona.nombre, email: persona.email })}
            </p>
            {errorEliminar && <Alert variant="danger">{t(errorEliminar)}</Alert>}
            {errorEstado && <Alert variant="danger">{t(errorEstado)}</Alert>}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setDialogEliminar(false)}>
              {t("cancel")}
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              {resEliminar.estado === "tiene_historial" && persona.activo && (
                <form action={enviarEstado}>
                  <input type="hidden" name="id" value={persona.id} />
                  <input type="hidden" name="activar" value="0" />
                  <input type="hidden" name="motivo" value={t("reasonInsteadOfDelete")} />
                  <Button type="submit" variant="outline" cargando={enviandoEstado}>
                    {t("deactivateInstead")}
                  </Button>
                </form>
              )}
              <form action={enviarEliminar}>
                <input type="hidden" name="id" value={persona.id} />
                <Button type="submit" variant="destructive" cargando={enviandoEliminar}>
                  {enviandoEliminar ? t("deleting") : t("delete")}
                </Button>
              </form>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Formulario completo para editar una cuenta existente (nombre, correo, idioma, rol, estado, descripción). */
export function FormularioEdicionCuenta({
  persona,
  roles,
  esYo,
  alCerrar,
}: {
  persona: PersonaDelEquipo;
  roles: readonly Rol[];
  esYo: boolean;
  alCerrar: () => void;
}) {
  const t = useTranslations("staff");
  const tRoles = useTranslations("roles");
  const avisar = useToast();
  const router = useRouter();
  const [estado, enviar, enviando] = useActionState<EstadoCuenta, FormData>(
    editarCuenta,
    { estado: "inicial" },
  );
  const esEstudiante = persona.rol === "estudiante";
  const rolEditable = (roles as readonly string[]).includes(persona.rol);
  const bloqueoIdentidad = !rolEditable && !esEstudiante;
  const enviadoRef = useRef(false);

  useEffect(() => {
    if (estado.estado === "ok" && !enviadoRef.current) {
      enviadoRef.current = true;
      avisar({ titulo: t("saved") });
      router.refresh();
      alCerrar();
    } else if (estado.estado !== "ok") {
      enviadoRef.current = false;
    }
  }, [estado.estado, avisar, t, router, alCerrar]);

  return (
    <form action={enviar} className="space-y-4">
      <input type="hidden" name="id" value={persona.id} />
      {/* El estado se cambia con «Suspender» / «Reactivar», que piden el motivo; aquí viaja tal cual. */}
      <input type="hidden" name="activo" value={persona.activo ? "1" : "0"} />
      {(esYo || !rolEditable) && <input type="hidden" name="rol" value={persona.rol} />}

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={`edit-nombre-${persona.id}`}>{t("fieldName")}</Label>
          <Input
            id={`edit-nombre-${persona.id}`}
            name="nombre"
            defaultValue={persona.nombre}
            required
            maxLength={120}
            disabled={bloqueoIdentidad}
            className="h-10 w-full"
            aria-invalid={estado.estado === "nombre_vacio" || undefined}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`edit-email-${persona.id}`}>{t("fieldEmail")}</Label>
          <Input
            id={`edit-email-${persona.id}`}
            name="email"
            type="email"
            defaultValue={persona.email}
            required
            autoCapitalize="none"
            spellCheck={false}
            disabled={bloqueoIdentidad}
            className="h-10 w-full"
            aria-invalid={
              estado.estado === "correo_invalido" || estado.estado === "correo_repetido" || undefined
            }
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`edit-rol-${persona.id}`}>{t("fieldRole")}</Label>
            <select
              id={`edit-rol-${persona.id}`}
              name={esYo || !rolEditable ? undefined : "rol"}
              defaultValue={persona.rol}
              disabled={esYo || !rolEditable}
              className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-campo border bg-card px-3 text-sm shadow-xs outline-none disabled:opacity-60 focus-visible:ring-[3px]"
            >
              {!(roles as readonly string[]).includes(persona.rol) && (
                <option value={persona.rol}>{tRoles(persona.rol as Rol)}</option>
              )}
              {roles.map((rol) => (
                <option key={rol} value={rol}>
                  {tRoles(rol)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`edit-idioma-${persona.id}`}>{t("fieldLanguage")}</Label>
            <select
              id={`edit-idioma-${persona.id}`}
              name="idioma"
              defaultValue={persona.idioma}
              disabled={bloqueoIdentidad}
              className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-campo border bg-card px-3 text-sm shadow-xs outline-none disabled:opacity-60 focus-visible:ring-[3px]"
            >
              <option value="es">{t("langEs")}</option>
              <option value="en">{t("langEn")}</option>
            </select>
          </div>
        </div>

        {esYo && <p className="text-meta">{t("selfRoleHint")}</p>}

        <div className="space-y-1.5">
          <Label htmlFor={`edit-desc-${persona.id}`}>{t("fieldDescription")}</Label>
          <Textarea
            id={`edit-desc-${persona.id}`}
            name="descripcion"
            defaultValue={persona.descripcion ?? ""}
            maxLength={280}
            disabled={bloqueoIdentidad}
            placeholder={t("fieldDescriptionPlaceholder")}
            className="min-h-20"
          />
        </div>
      </div>

      {claveDeError(estado.estado) && (
        <Alert variant="danger">{t(claveDeError(estado.estado)!)}</Alert>
      )}

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" cargando={enviando} disabled={bloqueoIdentidad}>
          {enviando && <Loader2 className="size-4 animate-spin" />}
          {enviando ? t("saving") : t("save")}
        </Button>

        <Button type="button" variant="ghost" onClick={alCerrar}>
          <X className="size-4" />
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

/** Alta: correo, nombre, rol e idioma. Devuelve la contraseña temporal una sola vez. */
export function FormularioAlta({
  roles,
  alCerrar,
}: {
  roles: readonly Rol[];
  alCerrar: () => void;
}) {
  const t = useTranslations("staff");
  const tRoles = useTranslations("roles");
  const router = useRouter();
  const [tipo, setTipo] = useState<"interno" | "externo">("interno");
  const [estado, enviar, enviando] = useActionState<EstadoCuenta, FormData>(
    crearCuenta,
    { estado: "inicial" },
  );

  useEffect(() => {
    if (estado.estado === "ok") {
      router.refresh();
    }
  }, [estado.estado, router]);

  if (estado.estado === "ok" && estado.contrasena) {
    return <Contrasena valor={estado.contrasena} alCerrar={alCerrar} />;
  }

  return (
    <form action={enviar} className="space-y-4">
      <input type="hidden" name="tipo" value={tipo} />
      <div className="space-y-4">
        <fieldset className="space-y-1.5">
          <legend className="text-label font-medium text-tinta">{t("fieldKind")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["interno", "externo"] as const).map((opcion) => (
              <Button
                key={opcion}
                type="button"
                variant={tipo === opcion ? "default" : "outline"}
                aria-pressed={tipo === opcion}
                onClick={() => setTipo(opcion)}
                className="justify-start"
              >
                {opcion === "interno" ? (
                  <Users className="size-4" aria-hidden />
                ) : (
                  <GraduationCap className="size-4" aria-hidden />
                )}
                {t(`kindCreate.${opcion}`)}
              </Button>
            ))}
          </div>
          {tipo === "externo" && <p className="text-meta">{t("externalHint")}</p>}
        </fieldset>

        <div className="space-y-1.5">
          <Label htmlFor="cuenta-email">{t("fieldEmail")}</Label>
          <Input
            id="cuenta-email"
            name="email"
            type="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            autoComplete="off"
            placeholder={t("fieldEmailPlaceholder")}
            className="h-10 w-full"
            aria-invalid={
              estado.estado === "correo_invalido" || estado.estado === "correo_repetido" || undefined
            }
          />
          <p className="text-meta">{t("fieldEmailHint")}</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cuenta-nombre">{t("fieldName")}</Label>
          <Input
            id="cuenta-nombre"
            name="nombre"
            required
            maxLength={120}
            className="h-10 w-full"
            aria-invalid={estado.estado === "nombre_vacio" || undefined}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {tipo === "interno" && (
            <div className="space-y-1.5">
              <Label htmlFor="cuenta-rol">{t("fieldRole")}</Label>
              <select
                id="cuenta-rol"
                name="rol"
                required
                className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-campo border bg-card px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
              >
                {roles.map((rol) => (
                  <option key={rol} value={rol}>
                    {tRoles(rol)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="cuenta-idioma">{t("fieldLanguage")}</Label>
            <select
              id="cuenta-idioma"
              name="idioma"
              defaultValue="es"
              className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-campo border bg-card px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
            >
              <option value="es">{t("langEs")}</option>
              <option value="en">{t("langEn")}</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cuenta-desc">{t("fieldDescription")}</Label>
          <Textarea
            id="cuenta-desc"
            name="descripcion"
            maxLength={280}
            placeholder={t("fieldDescriptionPlaceholder")}
            className="min-h-20"
          />
        </div>
      </div>

      {claveDeError(estado.estado) && <Alert variant="danger">{t(claveDeError(estado.estado)!)}</Alert>}

      <div className="flex items-center gap-2">
        <Button type="submit" cargando={enviando}>
          {enviando && <Loader2 className="size-4 animate-spin" />}
          {enviando ? t("creating") : t("create")}
        </Button>

        <Button type="button" variant="ghost" onClick={alCerrar}>
          <X className="size-4" />
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

/**
 * La contraseña temporal, una sola vez.
 *
 * En `font-mono` y con los guiones que trae, para poder dictarla sin equivocarse.
 */
function Contrasena({
  valor,
  alCerrar,
}: {
  valor: string;
  alCerrar: () => void;
}) {
  const t = useTranslations("staff");
  const [copiada, setCopiada] = useState(false);

  return (
    <div className="space-y-3 rounded-xl border border-marca-500/30 bg-marca-500/5 p-4">
      <p className="text-sm font-semibold">{t("passwordTitle")}</p>

      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-lg bg-card px-3 py-2 font-mono text-sm font-semibold tracking-wider">
          {valor}
        </code>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            navigator.clipboard?.writeText(valor).then(
              () => setCopiada(true),
              () => setCopiada(false),
            );
          }}
        >
          {copiada ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copiada ? t("copied") : t("copy")}
        </Button>
      </div>

      <Button type="button" size="sm" onClick={alCerrar}>
        {t("done")}
      </Button>
    </div>
  );
}

/**
 * Envía el enlace de recuperación de contraseña por correo sin modificar la
 * clave actual hasta que el usuario confirme el cambio.
 */
export function BotonEnviarRecuperacion({
  id,
  soloIcono = false,
}: {
  id: string;
  soloIcono?: boolean;
}) {
  const t = useTranslations("staff");
  const avisar = useToast();
  const [estado, enviar, enviando] = useActionState<EstadoRecuperacion, FormData>(
    enviarCorreoRecuperacion,
    { estado: "inicial" },
  );

  useEffect(() => {
    if (estado.estado === "ok" && estado.correo) {
      avisar({ titulo: t("recoverySent", { email: estado.correo }) });
    } else if (estado.estado === "sin_acceso") {
      avisar({ titulo: t("recoveryErrNoAccess") });
    } else if (estado.estado === "solo_developer") {
      avisar({ titulo: t("errDeveloperOnly") });
    } else if (estado.estado !== "inicial" && estado.estado !== "ok") {
      avisar({ titulo: t("errGeneric") });
    }
  }, [estado, avisar, t]);

  return (
    <form action={enviar} className="inline-flex">
      <input type="hidden" name="id" value={id} />
      <Button
        type="submit"
        variant={soloIcono ? "ghost" : "outline"}
        size={soloIcono ? "icon" : "sm"}
        cargando={enviando}
        title={t("sendRecovery")}
        aria-label={t("sendRecovery")}
      >
        {enviando ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Mail className="size-4" aria-hidden />
        )}
        {!soloIcono && t("sendRecovery")}
      </Button>
    </form>
  );
}

/** Filtro compacto por rol conectado a la URL (`?rol=`) para la tabla de Personal. */
export function FiltroRolPersonal({
  roles,
  rolActual,
}: {
  roles: readonly string[];
  rolActual: string;
}) {
  const t = useTranslations("staff");
  const tRoles = useTranslations("roles");
  const router = useRouter();

  return (
    <select
      aria-label={t("column.role")}
      value={rolActual || "todos"}
      onChange={(e) => {
        const valor = e.target.value;
        const params = new URLSearchParams(window.location.search);
        if (valor === "todos") params.delete("rol");
        else params.set("rol", valor);
        const qs = params.toString();
        router.replace(qs ? `/configuracion/usuarios?${qs}` : "/configuracion/usuarios");
      }}
      className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 rounded-campo border bg-card px-2.5 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
    >
      <option value="todos">{t("allRoles")}</option>
      {roles.map((rol) => (
        <option key={rol} value={rol}>
          {tRoles(rol as Rol)}
        </option>
      ))}
    </select>
  );
}

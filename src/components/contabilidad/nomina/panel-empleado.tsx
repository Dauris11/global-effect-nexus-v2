"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link } from "@/i18n/navigation";
import {
  aplicarMascaraFechaDdMmYyyy,
  formatearFechaDdMmYyyy,
  parsearFechaDdMmYyyy,
  parsearSalarioPositivo,
  type EstadoEmpleadoForm,
  type SexoEmpleado,
} from "@/lib/contabilidad/nomina-empleados";
import { claveDia } from "@/lib/fechas";
import { guardarEmpleadoAction } from "@/server/contabilidad/nomina/acciones";
import type { ProgramaNomina } from "@/server/contabilidad/nomina/configuracion/consultas";
import type {
  EmpleadoContable,
  UsuarioVinculableNomina,
} from "@/server/contabilidad/nomina/consultas";

const SIN_USUARIO = "__ninguno__";

/**
 * Panel lateral para crear o editar un empleado:
 * Nombres, Primer apellido, Segundo apellido, Fecha de nacimiento (DD/MM/YYYY),
 * Cédula/Pasaporte, Sexo (M/F), Salario, Fecha de ingreso (DD/MM/YYYY),
 * Programa, Estado (Activo/Inactivo) y Usuario vinculado (opcional).
 */
export function PanelEmpleado({
  abierto,
  onOpenChange,
  empleado,
  programas,
  usuarios,
  fechaHoyDdMmYyyy,
  onGuardado,
}: {
  abierto: boolean;
  onOpenChange: (abierto: boolean) => void;
  empleado: EmpleadoContable | null;
  programas: ProgramaNomina[];
  usuarios: UsuarioVinculableNomina[];
  fechaHoyDdMmYyyy: string;
  onGuardado?: (mensaje: string) => void;
}) {
  const t = useTranslations("contab.nomina");
  const router = useRouter();
  const [enCurso, iniciar] = useTransition();

  const [nombres, setNombres] = useState(empleado?.nombres ?? "");
  const [primerApellido, setPrimerApellido] = useState(empleado?.primer_apellido ?? "");
  const [segundoApellido, setSegundoApellido] = useState(empleado?.segundo_apellido ?? "");
  const [fechaNacimiento, setFechaNacimiento] = useState(
    empleado
      ? empleado.fecha_nacimiento_ddmmyyyy || formatearFechaDdMmYyyy(empleado.fecha_nacimiento)
      : "",
  );
  const [salario, setSalario] = useState(
    empleado && empleado.salario_base !== null ? empleado.salario_base.toFixed(2) : "",
  );
  const [programaId, setProgramaId] = useState(empleado?.programa_id ?? "");
  const [fechaIngreso, setFechaIngreso] = useState(
    empleado
      ? empleado.fecha_ingreso_ddmmyyyy || formatearFechaDdMmYyyy(empleado.fecha_ingreso)
      : fechaHoyDdMmYyyy,
  );
  const [sexo, setSexo] = useState<SexoEmpleado | "">(empleado?.sexo ?? "");
  const [documento, setDocumento] = useState(empleado?.documento_identidad ?? "");
  const [estado, setEstado] = useState<EstadoEmpleadoForm>(
    empleado ? (empleado.estado === "activo" ? "activo" : "inactivo") : "activo",
  );
  const [usuarioId, setUsuarioId] = useState<string>(empleado?.usuario_id ?? SIN_USUARIO);
  const [error, setError] = useState<string | null>(null);

  const programasDisponibles = programas.filter(
    (p) => p.activo || (empleado && p.id === empleado.programa_id),
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!nombres.trim()) {
      setError(t("empleadoForm.errores.nombres_requeridos"));
      return;
    }
    if (!primerApellido.trim()) {
      setError(t("empleadoForm.errores.primer_apellido_requerido"));
      return;
    }
    const nacimiento = parsearFechaDdMmYyyy(fechaNacimiento);

    if (!nacimiento || nacimiento > claveDia()) {
      setError(t("empleadoForm.errores.fecha_nacimiento_invalida"));
      return;
    }
    if (parsearSalarioPositivo(salario) === null) {
      setError(t("empleadoForm.errores.salario_invalido"));
      return;
    }
    if (!programaId) {
      setError(t("empleadoForm.errores.programa_requerido"));
      return;
    }
    if (!parsearFechaDdMmYyyy(fechaIngreso)) {
      setError(t("empleadoForm.errores.fecha_ingreso_invalida"));
      return;
    }
    if (sexo !== "M" && sexo !== "F") {
      setError(t("empleadoForm.errores.sexo_invalido"));
      return;
    }
    if (documento.trim().length < 3) {
      setError(t("empleadoForm.errores.documento_requerido"));
      return;
    }

    iniciar(async () => {
      const res = await guardarEmpleadoAction({
        id: empleado?.id,
        nombres,
        primer_apellido: primerApellido,
        segundo_apellido: segundoApellido,
        fecha_nacimiento: fechaNacimiento,
        salario,
        programa_id: programaId,
        fecha_ingreso: fechaIngreso,
        sexo,
        documento_identidad: documento,
        estado,
        usuario_id: usuarioId === SIN_USUARIO ? null : usuarioId,
      });

      if (!res.ok) {
        setError(t(`empleadoForm.errores.${res.error}`));
        return;
      }

      onOpenChange(false);
      onGuardado?.(empleado ? t("empleadoForm.actualizadoOk") : t("empleadoForm.creadoOk"));
      router.refresh();
    });
  };

  return (
    <SidePanelForm
      open={abierto}
      onOpenChange={onOpenChange}
      title={empleado ? t("empleadoForm.tituloEditar") : t("empleadoForm.tituloNuevo")}
      description={empleado ? empleado.codigo_empleado : t("empleadoForm.subtituloNuevo")}
      submitLabel={empleado ? t("empleadoForm.guardarCambios") : t("guardarEmpleado")}
      submitIcon={<Check className="size-4" />}
      pending={enCurso}
      onSubmit={handleSubmit}
      className="sm:max-w-xl"
    >
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg"
        >
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="emp-nombres" className="block leading-snug">
          {t("empleadoForm.nombres")} *
        </Label>
        <Input
          id="emp-nombres"
          value={nombres}
          onChange={(e) => setNombres(e.target.value)}
          placeholder={t("empleadoForm.nombresPlaceholder")}
          maxLength={120}
          required
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
        <div className="space-y-1.5">
          <Label htmlFor="emp-primer-apellido" className="block leading-snug">
            {t("empleadoForm.primerApellido")} *
          </Label>
          <Input
            id="emp-primer-apellido"
            value={primerApellido}
            onChange={(e) => setPrimerApellido(e.target.value)}
            placeholder={t("empleadoForm.primerApellidoPlaceholder")}
            maxLength={80}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="emp-segundo-apellido" className="block leading-snug">
            {t("empleadoForm.segundoApellido")}
          </Label>
          <Input
            id="emp-segundo-apellido"
            value={segundoApellido}
            onChange={(e) => setSegundoApellido(e.target.value)}
            placeholder={t("empleadoForm.segundoApellidoPlaceholder")}
            maxLength={80}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
        <div className="space-y-1.5">
          <Label htmlFor="emp-documento" className="block leading-snug">
            {t("empleadoForm.documento")} *
          </Label>
          <Input
            id="emp-documento"
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            placeholder={t("empleadoForm.documentoPlaceholder")}
            className="font-mono"
            maxLength={40}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="emp-fecha-nacimiento" className="block leading-snug">
            {t("empleadoForm.fechaNacimiento")} *
          </Label>
          <Input
            id="emp-fecha-nacimiento"
            type="text"
            inputMode="numeric"
            value={fechaNacimiento}
            onChange={(e) => setFechaNacimiento(aplicarMascaraFechaDdMmYyyy(e.target.value))}
            placeholder="DD/MM/YYYY"
            maxLength={10}
            className="font-mono tabular-nums"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
        <div className="space-y-1.5">
          <Label htmlFor="emp-sexo" className="block leading-snug">
            {t("empleadoForm.sexo")} *
          </Label>
          <Select value={sexo} onValueChange={(v) => setSexo(v as SexoEmpleado)}>
            <SelectTrigger id="emp-sexo" className="w-full">
              <SelectValue placeholder={t("empleadoForm.seleccionarSexo")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="M">{t("empleadoForm.sexoM")}</SelectItem>
              <SelectItem value="F">{t("empleadoForm.sexoF")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="emp-salario" className="block leading-snug">
            {t("empleadoForm.salario")} *
          </Label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-medium text-tinta-3">
              RD$
            </span>
            <Input
              id="emp-salario"
              type="text"
              inputMode="decimal"
              value={salario}
              onChange={(e) => setSalario(e.target.value.replace(/[^0-9.,]/g, ""))}
              placeholder="0.00"
              className="pl-11 text-right font-mono tabular-nums"
              required
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
        <div className="space-y-1.5">
          <Label htmlFor="emp-fecha-ingreso" className="block leading-snug">
            {t("empleadoForm.fechaIngreso")} *
          </Label>
          <Input
            id="emp-fecha-ingreso"
            type="text"
            inputMode="numeric"
            value={fechaIngreso}
            onChange={(e) => setFechaIngreso(aplicarMascaraFechaDdMmYyyy(e.target.value))}
            placeholder="DD/MM/YYYY"
            maxLength={10}
            className="font-mono tabular-nums"
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="emp-estado" className="block leading-snug">
            {t("estado")} *
          </Label>
          <Select value={estado} onValueChange={(v) => setEstado(v as EstadoEmpleadoForm)}>
            <SelectTrigger id="emp-estado" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="activo">{t("empleadoForm.activo")}</SelectItem>
              <SelectItem value="inactivo">{t("empleadoForm.inactivo")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emp-programa" className="block leading-snug">
          {t("empleadoForm.programa")} *
        </Label>
        <Select value={programaId} onValueChange={setProgramaId}>
          <SelectTrigger id="emp-programa" className="w-full">
            <SelectValue placeholder={t("empleadoForm.seleccionarPrograma")} />
          </SelectTrigger>
          <SelectContent>
            {programasDisponibles.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.nombre}
                {!p.activo ? ` (${t("empleadoForm.inactivo")})` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {programasDisponibles.length === 0 && (
          <p className="text-xs text-tinta-2">
            {t("empleadoForm.sinProgramas")}{" "}
            <Link
              href="/contabilidad/nomina/configuracion"
              className="font-medium text-marca-600 underline hover:text-marca-700"
            >
              {t("config.titulo")}
            </Link>
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emp-usuario" className="block leading-snug">
          {t("empleadoForm.usuarioVinculado")}
        </Label>
        <Select value={usuarioId} onValueChange={setUsuarioId}>
          <SelectTrigger id="emp-usuario" className="w-full">
            <SelectValue placeholder={t("empleadoForm.sinVincular")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SIN_USUARIO}>{t("empleadoForm.sinVincular")}</SelectItem>
            {usuarios.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.nombre} ({u.email})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-tinta-3">{t("empleadoForm.usuarioAyuda")}</p>
      </div>
    </SidePanelForm>
  );
}

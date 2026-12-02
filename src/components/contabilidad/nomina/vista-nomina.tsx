"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Calculator,
  FileSpreadsheet,
  Pencil,
  Search,
  UserPlus,
  Users,
} from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ProgramaNomina } from "@/server/contabilidad/nomina/configuracion/consultas";
import type {
  EmpleadoContable,
  NominaResumen,
  UsuarioVinculableNomina,
} from "@/server/contabilidad/nomina/consultas";

import { CalculadoraLaboral } from "./calculadora-laboral";
import { DialogoDetalleNomina } from "./dialogo-detalle-nomina";
import { DialogoNuevaNomina } from "./dialogo-nueva-nomina";
import { PanelEmpleado } from "./panel-empleado";

export function VistaNomina({
  nominas,
  empleados,
  programas,
  usuarios,
  cuentasBanco,
  puedeGestionarNomina,
  fechaHoyDdMmYyyy,
}: {
  nominas: NominaResumen[];
  empleados: EmpleadoContable[];
  programas: ProgramaNomina[];
  usuarios: UsuarioVinculableNomina[];
  cuentasBanco: Array<{ id: string; codigo: string; nombre: string }>;
  puedeGestionarNomina: boolean;
  fechaHoyDdMmYyyy: string;
}) {
  const t = useTranslations("contab.nomina");
  const [tabActiva, setTabActiva] = useState("empleados");

  // Filtros en vivo de empleados
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<"todos" | "activo" | "inactivo">("todos");
  const [filtroPrograma, setFiltroPrograma] = useState<string>("todos");

  // Panel lateral de empleado (crear / editar)
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [empleadoEditando, setEmpleadoEditando] = useState<EmpleadoContable | null>(null);
  const [avisoEmpleado, setAvisoEmpleado] = useState<string | null>(null);

  const empleadosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return empleados.filter((e) => {
      if (filtroEstado === "activo" && e.estado !== "activo") return false;
      if (filtroEstado === "inactivo" && e.estado === "activo") return false;
      if (filtroPrograma !== "todos" && e.programa_id !== filtroPrograma) return false;
      if (!q) return true;
      const texto = [
        e.nombres,
        e.apellidos,
        e.codigo_empleado,
        e.documento_identidad,
        e.programa_nombre,
        e.usuario_nombre ?? "",
        e.usuario_email ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return texto.includes(q);
    });
  }, [empleados, busqueda, filtroEstado, filtroPrograma]);

  const abrirNuevoEmpleado = () => {
    setAvisoEmpleado(null);
    setEmpleadoEditando(null);
    setPanelAbierto(true);
  };

  const abrirEditarEmpleado = (emp: EmpleadoContable) => {
    setAvisoEmpleado(null);
    setEmpleadoEditando(emp);
    setPanelAbierto(true);
  };

  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltroEstado("todos");
    setFiltroPrograma("todos");
  };

  return (
    <div className="space-y-6">
      <Tabs value={tabActiva} onValueChange={setTabActiva} className="w-full">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-linea pb-3">
          <TabsList className="bg-muted">
            <TabsTrigger value="empleados" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              {t("tabs.empleados")}
            </TabsTrigger>
            <TabsTrigger value="corridas" className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4" />
              {t("tabs.corridas")}
            </TabsTrigger>
            <TabsTrigger value="calculadora" className="flex items-center gap-2">
              <Calculator className="h-4 w-4" />
              {t("tabs.calculadora")}
            </TabsTrigger>
          </TabsList>

          <div className="flex gap-2">
            {tabActiva === "corridas" && puedeGestionarNomina && <DialogoNuevaNomina />}
            {tabActiva === "empleados" && puedeGestionarNomina && (
              <Button type="button" onClick={abrirNuevoEmpleado}>
                <UserPlus className="size-4" />
                {t("nuevoEmpleado")}
              </Button>
            )}
          </div>
        </div>

        {/* 1. Empleados */}
        <TabsContent value="empleados" className="mt-4 space-y-4">
          {avisoEmpleado && (
            <div
              role="status"
              className="rounded-lg border border-status-success-border bg-status-success-bg px-3 py-2 text-sm text-status-success-fg"
            >
              {avisoEmpleado}
            </div>
          )}

          {/* Barra de filtros en vivo */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-3" />
              <Input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder={t("empleadoLista.buscarPlaceholder")}
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={filtroPrograma}
                onValueChange={setFiltroPrograma}
              >
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder={t("empleadoLista.todosProgramas")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">{t("empleadoLista.todosProgramas")}</SelectItem>
                  {programas.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={filtroEstado}
                onValueChange={(v) => setFiltroEstado(v as "todos" | "activo" | "inactivo")}
              >
                <SelectTrigger className="w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">{t("empleadoLista.todosEstados")}</SelectItem>
                  <SelectItem value="activo">{t("empleadoForm.activo")}</SelectItem>
                  <SelectItem value="inactivo">{t("empleadoForm.inactivo")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {empleados.length === 0 ? (
            <EmptyState
              icon={Users}
              title={t("sinEmpleados")}
              description={t("empleadoLista.vacioDescripcion")}
              action={
                puedeGestionarNomina ? (
                  <Button type="button" onClick={abrirNuevoEmpleado}>
                    <UserPlus className="size-4" />
                    {t("nuevoEmpleado")}
                  </Button>
                ) : undefined
              }
            />
          ) : empleadosFiltrados.length === 0 ? (
            <EmptyState
              icon={Search}
              title={t("empleadoLista.sinResultados")}
              description={t("empleadoLista.sinResultadosDesc")}
              action={
                <Button type="button" variant="outline" onClick={limpiarFiltros}>
                  {t("empleadoLista.limpiarFiltros")}
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-linea bg-card shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-linea bg-muted text-xs font-medium text-tinta-2 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">{t("empleadoLista.empleado")}</th>
                    <th className="px-4 py-3">{t("empleadoForm.documento")}</th>
                    <th className="px-4 py-3">{t("empleadoForm.programa")}</th>
                    <th className="px-4 py-3">{t("empleadoForm.fechaIngreso")}</th>
                    <th className="px-4 py-3 text-center">{t("empleadoForm.sexo")}</th>
                    <th className="px-4 py-3">{t("empleadoLista.usuario")}</th>
                    <th className="px-4 py-3 text-right">{t("empleadoForm.salario")}</th>
                    <th className="px-4 py-3 text-center">{t("estado")}</th>
                    {puedeGestionarNomina && (
                      <th className="px-4 py-3 text-right">{t("acciones")}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {empleadosFiltrados.map((e) => (
                    <tr key={e.id} className="hover:bg-surface-2/50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-tinta">
                          {e.nombres} {e.apellidos}
                        </div>
                        <div className="font-mono text-xs text-tinta-3">{e.codigo_empleado}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-tinta-2 tabular-nums">
                        {e.documento_identidad}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="border-linea bg-surface-2 text-tinta-2">
                          {e.programa_nombre}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-tinta-2 tabular-nums">
                        {e.fecha_ingreso_ddmmyyyy}
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-medium text-tinta-2">
                        {e.sexo}
                      </td>
                      <td className="px-4 py-3">
                        {e.usuario_nombre ? (
                          <div>
                            <div className="text-tinta">{e.usuario_nombre}</div>
                            <div className="text-xs text-tinta-3">{e.usuario_email}</div>
                          </div>
                        ) : (
                          <span className="text-xs text-tinta-3">{t("empleadoForm.sinVincular")}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-tinta">
                        {e.salario_base !== null ? (
                          `RD$ ${e.salario_base.toLocaleString("es-DO", { minimumFractionDigits: 2 })}`
                        ) : (
                          <span className="italic text-tinta-3 text-xs">
                            {t("salarioConfidencial")}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <StatusBadge
                          status={e.estado === "activo" ? "activo" : "inactivo"}
                          label={
                            e.estado === "activo"
                              ? t("empleadoForm.activo")
                              : t("empleadoForm.inactivo")
                          }
                        />
                      </td>
                      {puedeGestionarNomina && (
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => abrirEditarEmpleado(e)}
                          >
                            <Pencil className="size-3.5" />
                            {t("empleadoLista.editar")}
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        {/* 2. Corridas de Nómina */}
        <TabsContent value="corridas" className="mt-4 space-y-4">
          {nominas.length === 0 ? (
            <EmptyState
              icon={FileSpreadsheet}
              title={t("sinNominas")}
              action={puedeGestionarNomina ? <DialogoNuevaNomina /> : undefined}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-linea bg-card shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-linea bg-muted text-xs font-medium text-tinta-2 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">{t("codigo")}</th>
                    <th className="px-4 py-3">{t("periodo")}</th>
                    <th className="px-4 py-3">{t("fechaCorte")}</th>
                    <th className="px-4 py-3 text-right">{t("devengado")}</th>
                    <th className="px-4 py-3 text-right">{t("tssEmpleado")}</th>
                    <th className="px-4 py-3 text-right">{t("isr")}</th>
                    <th className="px-4 py-3 text-right font-bold text-marca-500">{t("neto")}</th>
                    <th className="px-4 py-3 text-center">{t("estado")}</th>
                    <th className="px-4 py-3 text-right">{t("acciones")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {nominas.map((n) => (
                    <tr key={n.id} className="hover:bg-surface-2/50">
                      <td className="px-4 py-3 font-mono font-medium text-tinta">{n.codigo}</td>
                      <td className="px-4 py-3">
                        <span className="capitalize">{n.periodo_tipo.replace("_", " ")}</span>
                        <span className="ml-1 text-xs text-tinta-3">
                          ({n.mes}/{n.anio})
                        </span>
                      </td>
                      <td className="px-4 py-3 text-tinta-2">{n.fecha_corte}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        RD$ {n.total_devengado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-tinta-2">
                        RD${" "}
                        {(n.total_afp_empleado + n.total_sfs_empleado).toLocaleString("es-DO", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-tinta-2">
                        RD$ {n.total_isr_empleado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-marca-500">
                        RD$ {n.total_neto.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <StatusBadge
                          status={
                            n.estado === "pagada"
                              ? "pagado"
                              : n.estado === "aprobada"
                              ? "aprobado"
                              : n.estado === "anulada"
                              ? "anulado"
                              : "borrador"
                          }
                          label={n.estado}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DialogoDetalleNomina
                          nominaId={n.id}
                          codigo={n.codigo}
                          cuentasBanco={cuentasBanco}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        {/* 3. Calculadora Laboral */}
        <TabsContent value="calculadora" className="mt-4">
          <CalculadoraLaboral />
        </TabsContent>
      </Tabs>

      {puedeGestionarNomina && (
        <PanelEmpleado
          key={empleadoEditando?.id ?? (panelAbierto ? "nuevo" : "cerrado")}
          abierto={panelAbierto}
          onOpenChange={setPanelAbierto}
          empleado={empleadoEditando}
          programas={programas}
          usuarios={usuarios}
          fechaHoyDdMmYyyy={fechaHoyDdMmYyyy}
          onGuardado={(msg) => setAvisoEmpleado(msg)}
        />
      )}
    </div>
  );
}

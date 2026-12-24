"use client";

import { Progress } from "@/components/ui/progress";
import { useState, useTransition } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FileText,
  Globe,
  Loader2,
  Save,
  User,
} from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cambiarIdiomaDePantalla } from "@/i18n/cambiar-idioma";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { guardarPerfil, type EstadoPerfil } from "@/server/perfil/acciones";

/** Lo mismo que impone el bucket y vuelve a comprobar el servidor. */
const MAXIMO_DESCRIPCION = 280;

/** Tope del bucket `avatares`, el mismo que vuelve a mirar `guardarPerfil`. */
const MAXIMO_FOTO_MB = 2;
const EXTENSIONES_FOTO = ["jpg", "jpeg", "png", "webp"];

/**
 * Perfil propio: foto, nombre, presentación e idioma.
 */
export function FormularioPerfil({
  nombre,
  descripcion,
  idioma,
  fotoActual,
}: {
  nombre: string;
  descripcion: string | null;
  idioma: string;
  /** URL pública de la foto, o `null` para dibujar la inicial. */
  fotoActual: string | null;
}) {
  const t = useTranslations("profile");
  const router = useRouter();
  const ruta = usePathname();
  const enPantalla = useLocale();
  const [enviando, iniciarTransicion] = useTransition();
  const [estado, setEstado] = useState<EstadoPerfil>({ estado: "inicial" });

  const [nombreValor, setNombreValor] = useState(nombre);
  const [idiomaValor, setIdiomaValor] = useState(idioma);
  const [texto, setTexto] = useState(descripcion ?? "");
  // La foto sube directo a Storage al elegirla (`CampoArchivo`, con su vista previa y su barra); el servidor
  // la deja en 360 px. Tras guardar, el campo se vuelve a montar vacío: esa subida ya se consumió.
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [vueltaFoto, setVueltaFoto] = useState(0);

  const inicial = nombreValor.trim().charAt(0).toUpperCase() || "?";

  const porcentajeBio = Math.min(
    100,
    Math.round((texto.length / MAXIMO_DESCRIPCION) * 100),
  );

  const manejarEnvio = (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (subiendoFoto) return;

    // Nombre, idioma, presentación y la referencia de la foto (el `<input hidden name="foto">` del campo).
    const datos = new FormData(evento.currentTarget);

    iniciarTransicion(async () => {
      const resultado = await guardarPerfil(estado, datos);
      setEstado(resultado);
      if (resultado.estado === "ok") {
        setVueltaFoto((n) => n + 1);
        // Cambiar el idioma aquí cambia también la pantalla, no solo los correos.
        if (idiomaValor !== enPantalla) cambiarIdiomaDePantalla(idiomaValor as Locale, ruta);
        else router.refresh();
      }
    });
  };

  return (
    <form onSubmit={manejarEnvio} className="space-y-6">
      {/* Foto actual y campo para cambiarla */}
      <div className="flex flex-wrap items-start gap-5 rounded-card border border-linea/80 bg-muted/80 p-4">
        <div className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-card bg-marca-50 text-3xl font-semibold text-marca-700 shadow-card ring-4 ring-marca-500/20">
          {fotoActual ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fotoActual} alt={nombreValor} className="size-full object-cover" />
          ) : (
            <span>{inicial}</span>
          )}
        </div>

        <CampoArchivo
          key={vueltaFoto}
          name="foto"
          tipo="imagen"
          etiqueta={t("photo")}
          extensiones={EXTENSIONES_FOTO}
          maxMb={MAXIMO_FOTO_MB}
          // Una foto del celular pesa 4–8 MB: se reduce en el teléfono para caber en el tope del bucket.
          reducirImagenes
          onSubiendoCambio={setSubiendoFoto}
          className="min-w-0 flex-1"
        />
      </div>

      {/* Nombre e Idioma */}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label
            htmlFor="perfil-nombre"
            className="flex items-center gap-1.5 text-xs font-medium text-tinta-2"
          >
            <User className="size-4 text-marca-500" />
            {t("fieldName")}
          </Label>
          <Input
            id="perfil-nombre"
            name="nombre"
            value={nombreValor}
            onChange={(e) => setNombreValor(e.target.value)}
            required
            maxLength={120}
            aria-invalid={estado.estado === "nombre_vacio" || undefined}
            className="campo"
          />
        </div>

        <div className="space-y-2">
          <Label
            htmlFor="perfil-idioma"
            className="flex items-center gap-1.5 text-xs font-medium text-tinta-2"
          >
            <Globe className="size-4 text-marca-500" />
            {t("fieldLanguage")}
          </Label>
          <div className="relative">
            <select
              id="perfil-idioma"
              name="idioma"
              value={idiomaValor}
              onChange={(e) => setIdiomaValor(e.target.value)}
              className="campo w-full cursor-pointer appearance-none pr-8"
            >
              <option value="es">🇪🇸 {t("language.es")}</option>
              <option value="en">🇺🇸 {t("language.en")}</option>
            </select>
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-tinta-3">
              ▼
            </span>
          </div>
        </div>
      </div>

      {/* Bio / Presentación */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label
            htmlFor="perfil-bio"
            className="flex items-center gap-1.5 text-xs font-medium text-tinta-2"
          >
            <FileText className="size-4 text-marca-500" />
            {t("fieldBio")}
          </Label>
          <span className="font-mono text-xs text-tinta-3">
            {texto.length} / {MAXIMO_DESCRIPCION}
          </span>
        </div>

        <Textarea
          id="perfil-bio"
          name="descripcion"
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
          maxLength={MAXIMO_DESCRIPCION}
          rows={3}
          aria-invalid={estado.estado === "descripcion_larga" || undefined}
          className="resize-none rounded-area border-linea text-sm focus-visible:ring-marca-500/30"
        />

        {/* Barra de progreso de caracteres */}
        <Progress value={porcentajeBio} tono={texto.length > MAXIMO_DESCRIPCION * 0.9 ? "tinta" : "acento"} aria-hidden="true" />
              </div>

      {/* Alerta de estado */}
      {estado.estado !== "inicial" && (
        <div
          role="alert"
          className={`flex items-center gap-2.5 rounded-control p-3.5 text-xs font-medium transition-all ${
            estado.estado === "ok"
              ? "border border-marca-500/30 bg-marca-500/15 text-marca-600"
              : "border border-linea bg-tinta text-background"
          }`}
        >
          {estado.estado === "ok" ? (
            <CheckCircle2 className="size-4 shrink-0 text-marca-600" />
          ) : (
            <AlertCircle className="size-4 shrink-0 text-background/80" />
          )}
          <span>
            {estado.estado === "ok"
              ? t("saved")
              : estado.estado === "nombre_vacio"
                ? t("errName")
                : estado.estado === "descripcion_larga"
                  ? t("errBio")
                  : estado.estado === "foto_invalida"
                    ? t("errPhotoType")
                    : estado.estado === "foto_grande"
                      ? t("errPhotoSize")
                      : t("errGeneric")}
          </span>
        </div>
      )}

      {/* Botón de Guardar con icono de Save */}
      <div className="pt-2">
        <Button
          type="submit"
          cargando={enviando}
          disabled={subiendoFoto}
        >
          {enviando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : estado.estado === "ok" ? (
            <Check className="size-4" />
          ) : (
            <Save className="size-4" />
          )}
          <span>{enviando ? t("saving") : t("save")}</span>
        </Button>
      </div>
    </form>
  );
}

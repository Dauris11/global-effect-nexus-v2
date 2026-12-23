import { notFound } from "next/navigation";

import { Hero } from "@/components/landing/hero";
import { FONDO_ORIGINAL, type AnuncioPortada } from "@/lib/landing";

import "@/components/landing/landing.css";

/**
 * La portada con anuncios de muestra (`?n=0..4`, `?foto=1`), para revisar el carrusel sin publicar nada en la portada
 * de verdad. Solo en desarrollo; el texto es de demostración y no va a i18n.
 */
const MUESTRA: AnuncioPortada[] = [
  { id: "1", titulo: "Convocatoria de becas 2027", texto: "Inscripciones abiertas hasta el 15 de febrero.\nTrae tu récord de notas.", medio: { url: "/media/landing/hero-mobile.jpg", tipo: "imagen" }, mostrarTexto: true, boton: "Ver requisitos", enlace: "/login" },
  { id: "2", titulo: "Afiche de la campaña", texto: null, medio: { url: "/media/landing/hero-desktop-poster.jpg", tipo: "imagen" }, mostrarTexto: false, boton: "Más información", enlace: "https://example.org" },
  { id: "3", titulo: "Así fue la jornada", texto: null, medio: { url: "/media/landing/hero-desktop.mp4", tipo: "video" }, mostrarTexto: true, boton: null, enlace: null },
  { id: "4", titulo: "Un anuncio sin imagen con un titular bastante más largo de lo normal para ver cómo parte", texto: "Texto de apoyo.", medio: { url: "/no-existe.jpg", tipo: "imagen" }, mostrarTexto: true, boton: null, enlace: null },
];

export default async function PaginaPortadaMuestra({ searchParams }: { searchParams: Promise<{ n?: string; foto?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { n, foto } = await searchParams;

  return (
    <Hero
      idioma="es"
      fondo={foto ? { tipo: "foto", video: null, foto: "/media/landing/hero-mobile.jpg" } : FONDO_ORIGINAL}
      anuncios={MUESTRA.slice(0, Number(n ?? 4))}
    />
  );
}

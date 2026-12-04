import { exigeSegundoPaso } from "@/lib/segundo-paso";
import { metodoDe } from "@/server/auth/segundo-paso";

import type { Proveedor } from "../tipos";

/**
 * Seguridad de la PROPIA cuenta. Hoy, solo «Activar la verificación en dos pasos» para owner, developer y
 * contabilidad sin método (ronda 4): antes era un aviso metido en la barra superior que se cortaba; aquí es
 * una prioridad más del Inicio, que se puede posponer, y el banner descartable vive en Mi perfil.
 * Se mira la cuenta REAL: en «Ver como» no se le pide a la persona suplantada.
 */
export const proveedorSeguridad: Proveedor = {
  nombre: "seguridad",
  tipos: ["activar_dos_pasos"],
  async getItems({ usuario }) {
    if (usuario.suplantando || !exigeSegundoPaso(usuario.rolReal) || (await metodoDe(usuario.realId))) return [];

    return [
      {
        id: `activar_dos_pasos:${usuario.realId}`,
        tipo: "activar_dos_pasos",
        titulo: "Activar la verificación en dos pasos",
        contexto: "Protege tu cuenta con una app de autenticación o un código por correo",
        modulo: "seguridad",
        href: "/configuracion/perfil#seguridad",
        responsableId: usuario.id,
        accion: { label: "Activar", kind: "link" },
      },
    ];
  },
};

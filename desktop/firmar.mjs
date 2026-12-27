import { signAsync } from "@electron/osx-sign";

/**
 * Firma de la app de Mac. En GitHub lleva un certificado propio (secretos `MAC_FIRMA` y `MAC_FIRMA_CLAVE`): Apple no lo
 * avala, así que el aviso de la primera apertura sigue, pero la app instalada solo acepta actualizaciones con esa firma y los
 * permisos de cámara, micrófono y pantalla se guardan para el certificado, no para cada versión. La contraseña del Llavero
 * sí se pide una vez por versión: macOS ata esa clave a cada compilación si no hay cuenta de Apple de pago.
 * Sin el certificado (al compilar en otra máquina) queda la firma local de electron-builder.
 */
// `signAsync` y no `sign`: la otra no espera, y el paquete se cerraría con la app a medio firmar.
export default (opciones) => {
  if (!process.env.FIRMA_MAC) return signAsync(opciones);
  // La hora sellada por Apple solo cuenta en apps notarizadas, y pedirla archivo por archivo tarda minutos.
  const optionsForFile = (archivo) => ({ ...opciones.optionsForFile?.(archivo), timestamp: "none" });
  return signAsync({ ...opciones, identity: process.env.FIRMA_MAC, identityValidation: false, optionsForFile });
};

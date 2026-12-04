/**
 * Una cifra de `StatCard`. Antes contaba desde 0 hasta su valor al verse: en una captura salían «7» y «4» donde
 * el valor real era 17 y 9, una lectura falsa (ronda 4). Ahora se pinta el valor y nada más; el nombre se queda
 * para no tocar a quien la usa.
 */
export function CifraContador({ valor, className }: { valor: number; className?: string }) {
  return <p className={className}>{valor}</p>;
}

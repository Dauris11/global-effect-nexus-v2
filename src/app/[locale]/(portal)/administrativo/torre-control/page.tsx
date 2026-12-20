import { redirigir } from "@/i18n/navigation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * La torre de control ya no existe (regla 15): los enlaces viejos van a Inicio, y
 * `?usuario=<id>` (la torre de otra persona) a su vista «Equipo». Antes iban a
 * `/bandeja`, que solo redirigía otra vez.
 */
export default async function TorreControlAntigua({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ usuario?: string }>;
}) {
  const [{ locale }, { usuario }] = await Promise.all([params, searchParams]);

  redirigir(
    usuario && UUID.test(usuario)
      ? "/inicio?vista=equipo"
      : "/inicio",
    locale,
  );
}

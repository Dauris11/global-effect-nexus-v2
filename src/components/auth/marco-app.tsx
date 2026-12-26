import Image from "next/image";
import { useTranslations } from "next-intl";

/**
 * Marco del acceso dentro de la app de escritorio: el globo de la Fundación a toda la ventana y el formulario en una hoja.
 * No lleva «Volver al inicio» ni enlace en el logo, porque la app no tiene portada. Cabe sin desplazarse en la ventana más
 * pequeña que la app permite (760 × 516); `data-app` compacta lo de dentro.
 */
export function MarcoApp({ children }: { children: React.ReactNode }) {
  const t = useTranslations("auth");

  return (
    <div data-app className="relative flex min-h-dvh items-stretch overflow-clip bg-brand-950">
      <Image
        src="/media/globo-app.webp"
        alt=""
        width={1100}
        height={1100}
        priority
        className="pointer-events-none absolute -top-[26vh] -left-[18vh] size-[100vh] max-w-none opacity-15"
      />

      <div className="sticky top-0 hidden h-dvh flex-1 flex-col justify-between p-8 text-white min-[720px]:flex lg:p-12">
        <div className="flex items-center gap-3">
          <Image src="/media/landing/icono-app.webp" alt="" width={44} height={44} />
          <span className="text-section font-semibold text-white">Portal GlobalEffect</span>
        </div>
        <p className="max-w-[440px] text-[26px] leading-tight font-semibold tracking-tight text-balance lg:text-[34px]">{t("heroQuote")}</p>
      </div>

      <main className="relative flex w-full flex-col p-3 min-[720px]:w-[400px] lg:w-[480px]">
        <div className="flex flex-1 items-center justify-center rounded-hoja bg-card px-7 py-2 lg:px-12">
          <div className="w-full max-w-[380px]">{children}</div>
        </div>
      </main>
    </div>
  );
}

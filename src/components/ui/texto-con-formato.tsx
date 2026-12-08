import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { cn } from "@/lib/utils";

/**
 * Texto con formato (Markdown) escrito en el portal: instrucciones del docente y respuestas del estudiante.
 *
 * Seguro por construcción: `react-markdown` no interpreta HTML crudo (sin `rehype-raw`), así que un `<script>`
 * escrito en una tarea sale como texto. Solo se dejan los elementos de la barra del editor; las imágenes no
 * (una imagen remota avisaría a un tercero de quién abre la tarea), y los enlaces abren aparte y sin `referrer`
 * (`javascript:` lo quita el `urlTransform` por defecto). Un «# título» baja a h2: la página ya tiene su h1.
 */
const PERMITIDOS = ["p", "strong", "em", "del", "h2", "h3", "ul", "ol", "li", "a", "blockquote", "code", "pre", "br", "hr", "table", "thead", "tbody", "tr", "th", "td"];

export function TextoConFormato({ texto, className }: { texto: string; className?: string }) {
  return (
    <div
      className={cn(
        "text-body space-y-2 break-words text-tinta",
        "[&_h2]:text-section [&_h2]:font-semibold [&_h3]:font-semibold",
        "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5",
        "[&_a]:text-marca-600 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-linea-fuerte [&_blockquote]:pl-3 [&_blockquote]:text-tinta-2",
        "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-[13px] [&_pre]:overflow-x-auto [&_pre]:rounded-control [&_pre]:bg-muted [&_pre]:p-3",
        "[&_table]:w-full [&_table]:text-sm [&_td]:border [&_td]:border-linea [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-linea [&_th]:px-2 [&_th]:py-1",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        allowedElements={PERMITIDOS}
        unwrapDisallowed
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow">
              {children}
            </a>
          ),
        }}
      >
        {texto.replace(/^# /gm, "## ")}
      </ReactMarkdown>
    </div>
  );
}

export { textoPlano } from "@/lib/markdown";

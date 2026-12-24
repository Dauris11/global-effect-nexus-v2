import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Lo que escribe Elly, con sus listas, negritas y tablas. Lo comparten la ventanita y el chat de página completa.
 * `react-markdown` no interpreta HTML: lo que venga del modelo se pinta como texto, nunca como código de la página.
 */
export function TextoElly({ texto }: { texto: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed break-words">{children}</p>,
        strong: ({ children }) => <strong className="font-semibold text-tinta">{children}</strong>,
        em: ({ children }) => <em className="italic">{children}</em>,
        ul: ({ children }) => <ul className="my-1.5 ml-4 list-disc space-y-1">{children}</ul>,
        ol: ({ children }) => <ol className="my-1.5 ml-4 list-decimal space-y-1">{children}</ol>,
        li: ({ children }) => <li className="leading-relaxed">{children}</li>,
        h1: ({ children }) => <h3 className="font-semibold text-base mt-2 mb-1">{children}</h3>,
        h2: ({ children }) => <h4 className="font-semibold text-sm mt-2 mb-1">{children}</h4>,
        h3: ({ children }) => <h5 className="font-semibold text-xs mt-1.5 mb-1">{children}</h5>,
        code: ({ children }) => (
          <code className="rounded bg-black/10 dark:bg-white/10 px-1 py-0.5 font-mono text-xs">{children}</code>
        ),
        pre: ({ children }) => (
          <pre className="my-2 overflow-x-auto rounded bg-black/10 dark:bg-white/10 p-2 font-mono text-xs">{children}</pre>
        ),
        table: ({ children }) => (
          <div className="my-2 overflow-x-auto">
            <table className="w-full text-sm">{children}</table>
          </div>
        ),
        th: ({ children }) => <th className="px-2 py-1 text-left whitespace-nowrap">{children}</th>,
        td: ({ children }) => <td className="border-t border-linea px-2 py-1 align-top">{children}</td>,
        // Sin imágenes: pedir una a otro servidor podría sacar datos de la conversación en su dirección.
        img: () => null,
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer" className="underline hover:opacity-80 transition-opacity">
            {children}
          </a>
        ),
      }}
    >
      {texto}
    </ReactMarkdown>
  );
}

/**
 * Generación de embeddings (1536 dimensiones, compatible con `VECTOR(1536)` de
 * la migración `0012_ia.sql`) por REST sin dependencias extra.
 *
 * Usa `OPENAI_API_KEY` (`text-embedding-3-small`) o `GEMINI_API_KEY`
 * (`text-embedding-004` con `outputDimensionality: 1536`). Si no hay clave
 * disponible o la API falla, devuelve `null` para que la búsqueda continúe
 * funcionando por texto (`tsvector` + trigramas).
 */

const DIMENSION = 1536;

export async function generarEmbedding(texto: string): Promise<number[] | null> {
  const limpio = texto.trim().slice(0, 8000);
  if (!limpio) return null;

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: process.env.OPENAI_EMBEDDING_MODEL?.trim() || "text-embedding-3-small",
          input: limpio,
          dimensions: DIMENSION,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
        const vec = json.data?.[0]?.embedding;
        if (Array.isArray(vec) && vec.length === DIMENSION) return vec;
      }
    } catch {
      // Sigue al respaldo o texto.
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: { parts: [{ text: limpio }] },
            outputDimensionality: DIMENSION,
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      if (res.ok) {
        const json = (await res.json()) as { embedding?: { values?: number[] } };
        const vec = json.embedding?.values;
        if (Array.isArray(vec) && vec.length === DIMENSION) return vec;
      }
    } catch {
      // Sigue al respaldo de texto.
    }
  }

  return null;
}

export function vectorSql(vec: readonly number[] | null): string | null {
  if (!vec || vec.length !== DIMENSION) return null;
  return `[${vec.map((n) => (Number.isFinite(n) ? n : 0)).join(",")}]`;
}

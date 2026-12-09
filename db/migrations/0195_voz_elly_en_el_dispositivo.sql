-- La voz de Elly se genera en el propio navegador (Piper, gratis): ya no hay proveedor
-- de pago que medir. Fuera el medidor de voz (0193) y sus parámetros de presupuesto.
DROP TABLE IF EXISTS public.ai_uso_voz;

DELETE FROM public.parametro_institucional
 WHERE clave IN ('voz.presupuesto_mensual_usd', 'voz.precio_caracter_usd', 'voz.precio_segundo_usd');

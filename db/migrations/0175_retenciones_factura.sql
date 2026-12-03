-- ================================================================
-- PORTAL GLOBALEFFECT — 0175 · Retenciones de factura configurables
-- ================================================================
-- Las retenciones de ISR e ITBIS que se eligen al registrar una factura de
-- proveedor vivían escritas en el código (`retenciones-dgii.ts`): cambiar un
-- nombre o una tasa exigía un programador. Contabilidad pide mantenerlas ella
-- misma en Configuración › Parámetros legales › «Retenciones de factura».
--
-- `codigo` es la clave que guarda `factura_proveedor.tipo_retencion_isr/itbis`
-- desde la 0123: NO cambia al editar, así las facturas ya registradas siguen
-- apuntando a su retención. Lo que se edita es el nombre, la tasa y la base
-- legal. En contabilidad nada se borra: una retención se desactiva.
--
-- `tasa` es la tasa EFECTIVA sobre el monto de la factura (0.10 = 10 %,
-- 0.054 = 30 % del ITBIS del 18 %), como la usaba el código.
--
-- La carga inicial es el catálogo DGII que ya estaba en el código, tal cual.
-- Idempotente. Aplicar como rol `postgres`.
-- ================================================================

SELECT set_config('app.usuario_id',
                  (SELECT id::text FROM public.usuario
                    WHERE email IN ('sistema@globaleffect.org', 'admin@globaleffect.org')
                    ORDER BY (email = 'sistema@globaleffect.org') DESC LIMIT 1),
                  true),
       set_config('app.agente', '0175_retenciones_factura.sql', true);

CREATE TABLE IF NOT EXISTS contabilidad.retencion_factura (
  codigo         text PRIMARY KEY CHECK (codigo ~ '^[a-z0-9_]{3,80}$'),
  impuesto       text NOT NULL CHECK (impuesto IN ('isr', 'itbis')),
  nombre         text NOT NULL CHECK (btrim(nombre) <> ''),
  nombre_en      text,
  tasa           numeric(8,5) NOT NULL CHECK (tasa > 0 AND tasa <= 1),
  etiqueta_tasa  text,
  base_legal     text,
  aplica_a       text NOT NULL DEFAULT 'ambos' CHECK (aplica_a IN ('fisica', 'juridica', 'ambos')),
  activo         boolean NOT NULL DEFAULT true,
  orden          integer NOT NULL DEFAULT 0,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE contabilidad.retencion_factura IS
  'Retenciones de ISR/ITBIS que se eligen al registrar facturas de proveedor (Parámetros legales › Retenciones de factura).';

ALTER TABLE contabilidad.retencion_factura ENABLE ROW LEVEL SECURITY;
SELECT contabilidad.auditar_tabla('contabilidad.retencion_factura'::regclass);

INSERT INTO contabilidad.retencion_factura
  (codigo, impuesto, nombre, nombre_en, tasa, etiqueta_tasa, base_legal, aplica_a, orden)
VALUES
  ('isr_servicios_profesionales_10', 'isr', 'Honorarios por servicios profesionales y comisiones (Persona Física)', 'Professional service fees & commissions (Individual)', 0.1, '10%', 'Ley 11-92, Art. 309', 'fisica', 10),
  ('isr_alquileres_10', 'isr', 'Alquileres y arrendamientos (Persona Física)', 'Rentals & leases (Individual)', 0.1, '10%', 'Ley 11-92, Art. 309', 'fisica', 20),
  ('isr_servicios_tecnicos_2', 'isr', 'Servicios técnicos / no personales (albañilería, limpieza, plomería, mecánica, etc.)', 'Technical / non-personal services (masonry, cleaning, plumbing, etc.)', 0.02, '2%', 'Norma 07-07 / Art. 70 Dto. 139-98', 'fisica', 30),
  ('isr_rst_persona_fisica_10', 'isr', 'Persona Física acogida al RST o Contribuyente no registrado', 'Individual under RST or Unregistered taxpayer', 0.1, '10%', 'Reglamento RST', 'fisica', 40),
  ('isr_otras_rentas_10', 'isr', 'Otras rentas (Art. 309, Lit. f)', 'Other income (Art. 309, Lit. f)', 0.1, '10%', 'Ley 11-92, Art. 309, Lit. f', 'ambos', 50),
  ('isr_otras_rentas_2', 'isr', 'Otras rentas / Otras retenciones (2%)', 'Other income / Other withholdings (2%)', 0.02, '2%', 'Decreto 139-98 Art. 70 / Norma 07-2007', 'ambos', 60),
  ('isr_transferencia_bienes_2', 'isr', 'Transferencia de título y propiedades', 'Transfer of title and real property', 0.02, '2%', 'Ley 11-92', 'ambos', 70),
  ('isr_dividendos_10', 'isr', 'Dividendos pagados o acreditados', 'Dividends paid or credited', 0.1, '10%', 'Ley 253-12', 'ambos', 80),
  ('isr_intereses_no_residentes_5', 'isr', 'Intereses a no residentes', 'Interest paid to non-residents', 0.05, '5%', 'Ley 253-12', 'ambos', 90),
  ('isr_remesas_exterior_27', 'isr', 'Remesas al exterior', 'Remittances abroad', 0.27, '27%', 'Ley 253-12', 'ambos', 100),
  ('isr_premios_25', 'isr', 'Premios o ganancias promocionales / loterías', 'Prizes or promotional winnings / lotteries', 0.25, '25%', 'Ley 253-12', 'ambos', 110),
  ('isr_ganancia_capital_1', 'isr', 'Ganancia de capital', 'Capital gains', 0.01, '1%', 'Norma 07-2011', 'ambos', 120),
  ('isr_productos_carnicos_1', 'isr', 'Bienes o productos cárnicos (ganadería bovina)', 'Beef / livestock meat products', 0.01, '1%', 'Norma 04-2025', 'ambos', 130),
  ('itbis_pf_servicios_100', 'itbis', 'Servicios gravados prestados por Persona Física', 'Taxable services provided by an Individual', 0.18, '100% del ITBIS (18%)', 'IT-1 Sección A (100% ITBIS)', 'fisica', 140),
  ('itbis_comprobante_compras_100', 'itbis', 'Comprobante de Compras (Persona Física no registrada)', 'Purchase Receipt (Unregistered Individual)', 0.18, '100% del ITBIS (18%)', 'Norma General 05-19', 'fisica', 150),
  ('itbis_construccion_pf_100', 'itbis', 'Servicios de construcción por Persona Física', 'Construction services by an Individual', 0.18, '100% del ITBIS (18%)', 'Norma 07-07, Art. 3 P. IV', 'fisica', 160),
  ('itbis_rst_100', 'itbis', 'Proveedor acogido al Régimen Simplificado (RST)', 'Supplier under Simplified Tax Regime (RST)', 0.18, '100% del ITBIS (18%)', 'Reglamento RST', 'ambos', 170),
  ('itbis_sociedades_profesionales_30', 'itbis', 'Servicios profesionales liberales prestados por Sociedades', 'Liberal professional services by Companies', 0.054, '30% del ITBIS (5.4%)', 'Norma 02-05 (Casilla 43 IT-1)', 'juridica', 180),
  ('itbis_sociedades_alquiler_muebles_30', 'itbis', 'Alquiler de bienes muebles prestado por Sociedades', 'Movable property rental by Companies', 0.054, '30% del ITBIS (5.4%)', 'Norma 02-05 (Casilla 43 IT-1)', 'juridica', 190),
  ('itbis_construccion_pj_30', 'itbis', 'Servicios de construcción por Entidad Jurídica', 'Construction services by a Legal Entity', 0.054, '30% del ITBIS (5.4%)', 'Norma 07-07, Art. 3 P. IV', 'juridica', 200),
  ('itbis_seguridad_vigilancia_100', 'itbis', 'Servicios de seguridad o vigilancia por Sociedades', 'Security or surveillance services by Companies', 0.18, '100% del ITBIS (18%)', 'Norma 07-09 (Casilla 42 IT-1)', 'juridica', 210),
  ('itbis_entidades_no_lucrativas_100', 'itbis', 'Publicidad u otros servicios gravados a Entidades No Lucrativas', 'Advertising or taxable services to Non-Profit Entities', 0.18, '100% del ITBIS (18%)', 'Norma 01-11 (Casilla 40 IT-1)', 'juridica', 220),
  ('itbis_tarjetas_2', 'itbis', 'Pagos con tarjetas de crédito o débito (Adquirencia)', 'Credit or debit card payments (Acquiring)', 0.02, '2% del monto', 'Norma 06-23', 'ambos', 230)
ON CONFLICT (codigo) DO NOTHING;

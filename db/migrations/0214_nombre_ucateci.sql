-- 0214 · Nombre vigente de la UCATECI (22 dic 2026).
--
-- La 0095 la sembró como «Universidad Católica Tecnológica del Cibao», su nombre anterior; la institución
-- se llama hoy Universidad Católica del Cibao y conserva las siglas. Los expedientes no cambian: guardan
-- las siglas y el enlace al catálogo. Solo se toca si sigue el nombre viejo, por si alguien ya lo editó.
UPDATE public.universidad
   SET nombre = 'Universidad Católica del Cibao'
 WHERE siglas = 'UCATECI'
   AND nombre = 'Universidad Católica Tecnológica del Cibao';

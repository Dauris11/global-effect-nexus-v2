"""
Servidor de la voz de Elly AI en Modal (GPU por segundo, se apaga solo).

Expone `POST /v1/audio/speech` con el mismo contrato que usa el portal
(`src/server/ia/voz.ts`): `input`, `language`, `guidance_scale`, `response_format`.
La voz es siempre la de Elly: la referencia y su texto van dentro de la imagen,
así que `voice` se acepta pero no cambia nada.

Desplegar (desde la raíz del repo):
    modal secret create voz-elly ELLY_VOZ_CLAVE=<clave larga y aleatoria>
    modal deploy servicios/voz-elly/app.py
y poner en Vercel ELLY_VOZ_URL (la URL que imprime), ELLY_VOZ_CLAVE y ELLY_VOZ_PERFIL=elly.

No se registra el texto: son respuestas de Elly con datos de personas.
"""

import hmac
import io
import os
import subprocess
from pathlib import Path

import modal

AQUI = Path(__file__).resolve().parent
REFERENCIA_LOCAL = AQUI.parent.parent / "docs" / "referencia" / "voz-elly" / "referencia-elly.mp3"

# Texto EXACTO de la referencia: VoxCPM2 clona mejor la voz (y su ritmo conversacional) con él.
TEXTO_REFERENCIA = (
    "Hola, ¿cómo estás? Soy Eli. Mira, yo te ayudo con lo que necesites aquí en el portal, "
    "ya sea con tus clases, con alguna solicitud… o simplemente si tienes una duda. "
    "Tranquila, que lo resolvemos juntas."
)

# Igual que VENTANA_ENCENDIDA_VOZ_S en src/lib/voz.ts: el medidor del portal estima el costo con ella.
VENTANA_ENCENDIDA_S = 600
MAXIMO_CARACTERES = 400

imagen = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("voxcpm==2.0.3", "fastapi[standard]", "soundfile")
    # Los pesos dentro de la imagen: el arranque en frío no los descarga cada vez.
    .run_commands(
        "python -c \"from huggingface_hub import snapshot_download; snapshot_download('openbmb/VoxCPM2')\""
    )
    .add_local_file(str(REFERENCIA_LOCAL), "/voz/referencia.mp3", copy=True)
    .run_commands("ffmpeg -loglevel error -y -i /voz/referencia.mp3 /voz/referencia.wav")
)

app = modal.App("voz-elly", image=imagen)


@app.cls(
    gpu="L4",  # 24 GB; VoxCPM2 pide ~8. Si se cambia, cambiar también voz.precio_segundo_usd en el portal.
    scaledown_window=VENTANA_ENCENDIDA_S,
    timeout=120,
    # El arranque en frío (cargar VoxCPM2 en la GPU) pasa de los 120 s por defecto de Modal.
    startup_timeout=600,
    # Foto de la memoria (también la de la GPU) tras cargar el modelo: los arranques siguientes
    # la restauran en vez de cargar VoxCPM2 desde cero (~75 s → unos segundos).
    enable_memory_snapshot=True,
    experimental_options={"enable_gpu_snapshot": True},
    max_containers=1,  # Un solo contenedor: el gasto no se multiplica con picos.
    secrets=[modal.Secret.from_name("voz-elly")],
)
class VozElly:
    @modal.enter(snap=True)
    def cargar(self):
        import inspect

        from voxcpm import VoxCPM

        opciones = {"load_denoiser": False}
        # Sin torch.compile: compilar suma ~80 s a cada arranque en frío y el contenedor se apaga
        # tras unos minutos sin uso, así que se pagaría ese arranque una y otra vez.
        if "optimize" in inspect.signature(VoxCPM.from_pretrained).parameters:
            opciones["optimize"] = False
        self.modelo = VoxCPM.from_pretrained("openbmb/VoxCPM2", **opciones)
        self.frecuencia = self.modelo.tts_model.sample_rate

    @modal.enter(snap=False)
    def calentar(self):
        # Tras restaurar la foto, la primera síntesis es lenta (~25 s: la GPU prepara sus núcleos).
        # Se hace aquí, antes de aceptar peticiones, para que la primera lectura real sea rápida.
        self.sintetizar("Hola.", 1.8)

    def sintetizar(self, texto: str, guia: float) -> bytes:
        import soundfile as sf

        onda = self.modelo.generate(
            text=texto,
            prompt_wav_path="/voz/referencia.wav",
            prompt_text=TEXTO_REFERENCIA,
            reference_wav_path="/voz/referencia.wav",
            cfg_value=guia,
            inference_timesteps=10,
        )
        wav = io.BytesIO()
        sf.write(wav, onda, self.frecuencia, format="WAV")

        mp3 = subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-f", "wav", "-i", "pipe:0", "-b:a", "96k", "-f", "mp3", "pipe:1"],
            input=wav.getvalue(),
            capture_output=True,
            check=True,
        )

        return mp3.stdout

    @modal.asgi_app()
    def web(self):
        from fastapi import FastAPI, HTTPException, Request, Response
        from pydantic import BaseModel, Field

        clave = os.environ["ELLY_VOZ_CLAVE"]
        api = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

        class Pedido(BaseModel):
            input: str = Field(min_length=1, max_length=MAXIMO_CARACTERES)
            language: str = "es"
            guidance_scale: float = Field(default=1.8, ge=1.0, le=3.0)
            response_format: str = "mp3"
            model: str | None = None
            voice: str | None = None

        @api.post("/v1/audio/speech")
        def hablar(pedido: Pedido, request: Request):
            enviada = request.headers.get("authorization", "").removeprefix("Bearer ").strip()

            if not hmac.compare_digest(enviada.encode(), clave.encode()):
                raise HTTPException(status_code=401)

            return Response(self.sintetizar(pedido.input.strip(), pedido.guidance_scale), media_type="audio/mpeg")

        @api.post("/v1/despertar")
        def despertar(request: Request):
            # Llegar aquí ya encendió el contenedor (el modelo carga en `cargar`): el portal lo llama
            # al abrir Elly para que la primera respuesta no espere el arranque en frío (~75 s).
            enviada = request.headers.get("authorization", "").removeprefix("Bearer ").strip()

            if not hmac.compare_digest(enviada.encode(), clave.encode()):
                raise HTTPException(status_code=401)

            return Response(status_code=204)

        return api

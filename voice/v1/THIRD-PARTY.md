# Local voice components
The application does not distribute third-party model or runtime binaries. When the user explicitly installs a voice, the browser downloads pinned binaries and verifies SHA-256, then saves them to an isolated offline cache / IndexedDB. No training names or user text are transmitted.

- ONNX Runtime Web 1.18.0, MIT: https://github.com/microsoft/onnxruntime/tree/v1.18.0 ; npm https://www.npmjs.com/package/onnxruntime-web/v/1.18.0
- @diffusionstudio/piper-wasm 1.0.0, package metadata MIT: https://www.npmjs.com/package/@diffusionstudio/piper-wasm/v/1.0.0 ; https://github.com/diffusionstudio/piper-wasm
- Piper phonemizer upstream: https://github.com/rhasspy/piper-phonemize ; eSpeak NG source and GPL terms: https://github.com/espeak-ng/espeak-ng
- Models and voice-specific licenses: https://huggingface.co/rhasspy/piper-voices/tree/6249c8a9178e606f0de19227d5426e5dfaf9fc9e/ru/ru_RU ; Ruslan dataset CC BY-NC-SA 4.0, intended for personal noncommercial use. Models fetched directly from Hugging Face on user request.

Version 1.2.179 also ships a small, pre-generated timer audio fragment pack in `voice/time-v1/` for each listed voice. These are synthesized sound clips, not model weights or runtime binaries. Ruslan clips are for personal noncommercial use.

Version 1.2.180 adds:
- Irina, from the pinned revision of rhasspy/piper-voices already listed above. The original MODEL_CARD at that revision states that the training dataset license is unknown: https://huggingface.co/rhasspy/piper-voices/blob/6249c8a9178e606f0de19227d5426e5dfaf9fc9e/ru/ru_RU/irina/medium/MODEL_CARD . No model weights distributed; intended for personal use. Commercial rights are unverified.
- Terra (checkpoint terra5871): https://huggingface.co/rraaww/ru_piper/tree/ba4a8c784ff536f71e4dd48bd6815092fb02cd65 . The repository is marked Apache-2.0; the author describes its checkpoints as experimental and training-data permissions are not specified. No model weights distributed. Commercial rights are unverified.
- The timer fragments and preview examples in `voice/time-v1/irina.bin` and `voice/time-v1/terra.bin` are newly generated speech, not source recordings or model weights, supplied for personal use.

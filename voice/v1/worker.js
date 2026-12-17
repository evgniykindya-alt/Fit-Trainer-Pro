/* Piper phonemization and ONNX inference. No network requests for text or models. */
'use strict';
importScripts('vendor/ort.wasm.min.js', 'vendor/piper_phonemize.js');
const base = new URL('vendor/', self.location.href).href;
ort.env.wasm.wasmPaths = base;
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
let session, config, phonemeData, phonemeWasm;
async function phonemes(text) {
    let ids;
    const m = await createPiperPhonemize({
        locateFile: name => base + name,
        wasmBinary: phonemeWasm,
        getPreloadedPackage: () => phonemeData,
        print: line => { try { const o = JSON.parse(line); if (Array.isArray(o.phoneme_ids)) ids = o.phoneme_ids; } catch (_) {} },
        printErr: () => {}
    });
    m.callMain(['-l', config.espeak.voice, '--input', JSON.stringify([{text}]), '--espeak_data', '/espeak-ng-data']);
    if (!ids || !ids.length) throw Error('Piper: empty phonemes');
    return BigInt64Array.from(ids, BigInt);
}
let queue = Promise.resolve();
self.onmessage = e => {
    const {id, type, model, settings, text} = e.data;
    queue = queue.then(async () => {
        try {
            if (type === 'init') {
                config = settings;
                if (!config?.espeak?.voice || !config.audio?.sample_rate) throw Error('Invalid voice configuration');
                if (session) await session.release();
                session = await ort.InferenceSession.create(await model.arrayBuffer(), {executionProviders:['wasm'], graphOptimizationLevel:'all'});
                [phonemeData,phonemeWasm] = await Promise.all(['piper_phonemize.data','piper_phonemize.wasm'].map(async n => {
                    const r = await fetch(base+n); if (!r.ok) throw Error('Runtime unavailable'); return r.arrayBuffer();
                }));
                self.postMessage({id,ok:true});
            } else if (type === 'synth') {
                if (!session) throw Error('Voice not ready');
                const ids = await phonemes(text);
                const inf = config.inference;
                const feeds = {
                    input: new ort.Tensor('int64',ids,[1,ids.length]),
                    input_lengths: new ort.Tensor('int64',BigInt64Array.of(BigInt(ids.length)),[1]),
                    scales: new ort.Tensor('float32',Float32Array.of(inf.noise_scale,inf.length_scale,inf.noise_w),[3])
                };
                if (session.inputNames.includes('sid')) feeds.sid = new ort.Tensor('int64',BigInt64Array.of(0n),[1]);
                const out = (await session.run(feeds)).output.data;
                const pcm = new Float32Array(out);
                self.postMessage({id,ok:true,pcm,rate:config.audio.sample_rate},[pcm.buffer]);
            } else throw Error('Unknown command');
        } catch (err) { self.postMessage({id,ok:false,error:String(err?.message || err)}); }
    });
};

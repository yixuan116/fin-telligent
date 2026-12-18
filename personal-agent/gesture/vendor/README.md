# 🪄 vendor files

Served from this origin so the 🪄 tab loads, and keeps working offline,
without a CDN. Same versions the page used from the CDN before.

| File | Source | SHA-256 |
| --- | --- | --- |
| `tasks-vision-1.4.0/vision_bundle.mjs` | npm `@mediapipe/tasks-vision@1.4.0` (Apache-2.0, `LICENSE`, `NOTICE`) | `17897aaa970254b67480e15e574a07eefff881b837e64e686e0b09ccd1db80e6` |
| `tasks-vision-1.4.0/wasm/vision_wasm_internal.js` | same package | `6923fb81cd329cc178bf6431810b075a5318ed82d4727ed0c14b99b4657159bb` |
| `tasks-vision-1.4.0/wasm/vision_wasm_internal.wasm` | same package | `f576c8eb51efd419e700b13c5802cfb9df1d150e1ada442a73eb1194bb2683e3` |
| `models/hand_landmarker.task` | `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` | `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` |
| `models/blaze_face_short_range.tflite` | `https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite` | `b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f` |

Only the non-module wasm pair is here: `FilesetResolver.forVisionTasks`
loads `vision_wasm_internal.*` unless asked for the module build.

To move to another version, download it into a new `tasks-vision-x.y.z/` (no @: the asset server redirects it),
point `CONFIG.vision` in `../features.js` at it, and bump `VERSION` in
`/sw.js` so devices fetch the new files.

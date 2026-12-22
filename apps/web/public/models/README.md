# On-device photo model

`tinyclip-vision-q8.onnx` is the image half of [`wkcn/TinyCLIP-ViT-8M-16-Text-3M-YFCC15M`](https://huggingface.co/wkcn/TinyCLIP-ViT-8M-16-Text-3M-YFCC15M) (MIT, © Microsoft Corporation, revision `a2a8c6ea`). It was exported to ONNX with its MatMul weights quantized to 8 bits, and it outputs a normalized vector of 256 features. It was not retrained.

`src/lib/photo-model-heads.json` holds two small linear layers trained for AccessForge on those features. The photos were street-view crops from Project Sidewalk's `sidewalk-validator-ai-dataset-*` sets on Hugging Face, with labels checked by people. No photo is stored in this repository. Those dataset pages state no license; Project Sidewalk publishes the models it trained on them under MIT. Confirm the terms before relying on this beyond a demonstration.

## Measured on 2026-12-21

1,950 training photos, and 500 test photos from the datasets' own test split.

| Question                                                      | Result                                             |
| ------------------------------------------------------------- | -------------------------------------------------- |
| Type, four answers (three barrier types or "no barrier")      | 64% right                                          |
| Type, when at least 60% sure (the only time the app suggests) | 76% right (119 of 156); 72% in cross-validation    |
| Photos with no such barrier that still got a suggestion       | 24 of 200                                          |
| Severity, three levels (117 Seattle photos)                   | 45% right, 46% averaged over levels; chance is 33% |

## Limits

- Tested on street-view crops centred on the problem, **not on phone photos**. Expect worse results there.
- It never suggests "no sidewalk" or "steep slope": there were no labelled photos for them.
- Severity is weak. Project Sidewalk's levels 1, 2 and 3 are mapped to 2, 3 and 4 on our 1 to 5 scale. That mapping is our assumption.
- It has not been tested on indoor photos, people or other unrelated pictures.

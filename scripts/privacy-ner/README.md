# Optional local recognizer

This CPU worker adds person spans and location spans with explicit address context.
Keep schema checks and deterministic detectors active. An empty prediction does not certify
that text is anonymous. English and Chinese are in the training languages. Vietnamese
predictions rely on cross-language transfer, so benchmark each supported language separately.

The [Davlan multilingual DistilBERT classifier](https://huggingface.co/Davlan/distilbert-base-multilingual-cased-ner-hrl)
is published under [AFL 3.0](https://opensource.org/license/afl-3.0).
The [quantized ONNX conversion by Xenova](https://huggingface.co/Xenova/distilbert-base-multilingual-cased-ner-hrl/commit/c2a4dbf593c57f47004c5bc2d3770d311aee9c43)
and tokenizer are pinned together. Build only from this directory on the approved host.
The separate download stage verifies both digests and never reads a sample or credential.

Run as a non-root UID with a dedicated Unix socket directory writable only to the worker.
Bind the same directory read-only into the consuming QA service. Grant it group access to
the socket (0660), set `ATOMS_NER_SOCKET=/run/atoms-privacy/ner.sock` and use no TCP port.
Keep the worker network disabled, root filesystem read-only and all capabilities dropped.
The test worker uses 1.5 CPUs, 960 MiB memory and 32 processes. Keep samples outside the image.

Each socket request is one JSON-encoded UTF-8 string terminated by a newline. Each response is
a JSON array of [start, end, category] triples. Offsets use Python Unicode code points and
exclude the end. The adapter chunks long inputs with overlap. Truncation, timeout or a closed
connection blocks the protected operation. Leaving the environment variable unset disables
this optional layer. Never run a remote inference fallback.

The second message form `{"raster":"<base64>"}` accepts one PNG or JPEG.
Tesseract reads English, Vietnamese and Chinese text from stdin. Empty results,
timeout or detected sensitive content block remote uploads in this configuration.
OCR can miss small or obscured text. The browser also restricts visible regions.

For QA, bind the dedicated socket directory read-write to the worker as UID
12001 and read-only to the API and Recorder. Set ATOMS_NER_SOCKET on both
consumers. Verify from each container before completing deployment. Never
grant socket access to a generated skill. Roll back the matching application
images and overlay before retiring the worker.

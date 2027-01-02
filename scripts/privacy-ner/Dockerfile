# Build only from scripts/privacy-ner. No repository, sample or secret is in the context.
FROM python:3.12-slim AS weights
WORKDIR /model
COPY fetch.py .
RUN python fetch.py

FROM python:3.12-slim
WORKDIR /worker
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr tesseract-ocr-vie tesseract-ocr-chi-tra tesseract-ocr-chi-sim \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir --only-binary=:all: --no-deps \
    onnxruntime==1.21.0 numpy==2.2.4 tokenizers==0.21.1 packaging==24.2 \
    flatbuffers==25.2.10 protobuf==5.29.4 coloredlogs==15.0.1 humanfriendly==10.0 \
    sympy==1.13.3 mpmath==1.3.0
ENV PYTHONDONTWRITEBYTECODE=1 OMP_NUM_THREADS=1 TOKENIZERS_PARALLELISM=false
COPY --from=weights /model/model.onnx /model/tokenizer.json ./
COPY --chmod=0444 worker.py ./
USER 10001:10001
ENTRYPOINT ["python", "-I", "-B", "worker.py"]

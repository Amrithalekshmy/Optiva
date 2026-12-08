FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt ./
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr-eng tesseract-ocr \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir -r requirements.txt
RUN useradd --system --uid 10001 optiva
COPY optiva ./optiva
USER optiva
EXPOSE 8000
CMD ["uvicorn", "optiva.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends gcc libpq-dev \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
# pip ne sert qu'a la construction : retire ensuite de l'image avec les
# bibliotheques qu'il embarque (urllib3, msgpack, setuptools anciens signales
# par Trivy).
RUN pip install --no-cache-dir -r requirements.txt \
    && pip uninstall -y pip

COPY . .

RUN adduser --disabled-password --gecos '' api-user
USER api-user

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*", "--no-server-header"]

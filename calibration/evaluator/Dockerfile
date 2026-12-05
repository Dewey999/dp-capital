FROM node:22-bookworm-slim AS node
FROM python:3.12-slim-bookworm
WORKDIR /app
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py *.cjs *.js contract.json ./
# The shared browser engine uses this relative path in Node.
RUN mkdir -p calibration/collector && cp policies.js calibration/collector/
CMD ["python","job.py"]

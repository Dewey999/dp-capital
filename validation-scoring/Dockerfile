# Reviewed immutable Node 22 image digest required. No unpinned default.
ARG NODE_BASE
FROM ${NODE_BASE}
WORKDIR /app
COPY --chown=node:node score.cjs evidence.cjs cloud-runner.cjs ./
COPY --chown=node:node frozen ./frozen
ENV FROZEN_VALIDATION_ROOT=/app/frozen VALIDATION_UNIVERSE=/app/frozen/universe.json ENABLE_EVIDENCE_WRITES=false ENABLE_SCORE_WRITES=false
USER node
ENTRYPOINT ["node"]
CMD ["evidence.cjs"]

# Portfolio walkthrough and demo script

This walkthrough describes the implemented user path. It is not a report of a real plant investigation, and it does not include an invented diagnosis or benchmark result.

## Reproducible investigation walkthrough

Use an isolated local environment with PostgreSQL, Redis/Valkey, Qdrant, the API, the intelligence service, and an explicitly configured LLM provider. Seed a local organization only with a unique `DEMO_SEED_PASSWORD`. Use machine data and manuals that you own or are authorized to process.

1. **Register an asset.** In **Machines**, enter a test machine and its operating context. Keep the environment isolated and use non-production identifiers.
2. **Prepare a diagnostic.** Select the asset in **Diagnostics** and upload an authorized CSV/TXT file containing exactly 2,048 finite vibration samples. The UI validates the format and displays the captured trace before submission; source sensor files are not retained by prediction.
3. **Review the model output.** Record the model version, predicted class, class scores, confidence, validation status, and request identifier. Treat the class score as an unverified model output, not a confirmed fault or calibrated physical probability.
4. **Create an investigation.** In **AI Investigation**, select the asset and add a question such as: “What evidence is available for this machine’s recent vibration anomaly, and what information is still missing?” This is an example prompt only, not a diagnosis.
5. **Inspect evidence.** Review the actual retrieved document citations, revision/page/chunk identifiers, diagnostic context, hypotheses, missing information, and inspection suggestions returned by the configured services. Verify each citation against the source manual. If evidence is insufficient, record the abstention rather than filling gaps with assumptions.
6. **Record human review.** Add only findings verified by an engineer. Approve or close the investigation through the authorized workflow; approval is not an actuator command.
7. **Export a report.** Generate a report from the actual organization records and review the exported JSON for personal, proprietary, or confidential data before sharing.

No example prediction, retrieval score, citation, or maintenance action is supplied here because no reviewed industrial dataset is included in this repository.

## Short public-site video

The [20-second MaintIQ UI montage](portfolio-demo.mp4) uses screenshots from the local landing, setup, and sign-in pages, followed by an explicit benchmark-status card. It is a captioned still-image montage, not a live screen recording or authenticated investigation. No production metrics, customer data, or diagnostic results are shown.

For a future authenticated demo, record the investigation workflow in an isolated environment, verify all on-screen data is authorized, include the model-version caveat, and keep the result explicitly marked as a test if it uses synthetic data.

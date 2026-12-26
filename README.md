# CornerGO Haulmer

Use Node.js 22.24+ (22.x) or 24.x and install dependencies with `npm ci`.

Keep the SII CAF XML outside the repository with access limited to the service account.
Set `CAF_FILE` to its absolute path in the local `.env` file. Run `node caf.js`
only when importing an authorized folio range into the configured database.
Never publish the XML or include it in logs or deployment artifacts.

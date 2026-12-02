# RealKYC

RealKYC is a local video KYC research project for classroom demonstrations. The React workspace supports account registration, sign-in, camera and document capture, and a searchable-by-source audit log. FastAPI serves the application and performs inference on the same computer as the browser.

## Start on Windows

Use Python 3.12 and Node.js 22 or later. Run these commands from the repository root in PowerShell:

```powershell
.\setup-model.ps1
python setup_identity_models.py
.\start.ps1
```

Open [RealKYC](http://127.0.0.1:8000). The first two commands install the optional Qwen and face comparison models with checksum verification. The launcher installs app dependencies, builds React, starts the installed Qwen model and serves the app on loopback. Local accounts can use the workspace offline after installation. Press Ctrl+C to stop the launcher.

On Linux or macOS, run `bash start.sh` using Python 3.12. To enable the SLM, install the [llama.cpp server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md), download the [Qwen2.5 instruct Q4_K_M GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) and start it on the same computer:

```bash
llama-server --host 127.0.0.1 --port 8081 --model /absolute/path/to/qwen2.5-0.5b-instruct-q4_k_m.gguf --alias qwen2.5-0.5b-instruct --ctx-size 1024 --parallel 1 --no-ui
```

Set the same bearer key in `LLAMA_API_KEY` for llama.cpp and `REALKYC_SLM_KEY` for the app if you launch the services separately.

## Clerk sign-in

Put `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in the ignored `.env` file at the repository root. Restart the launcher after changing the keys. Clerk's sign-in and sign-up pages show the providers enabled in your [Clerk instance](https://dashboard.clerk.com/).

Clerk sign-in requires internet access. RealKYC verifies the signed Clerk session, then opens its own HttpOnly session before loading the verification workspace. Clerk scripts load on the sign-in routes only. The existing local accounts remain available at `/local-login`, and their records stay associated with those accounts. Clerk account identities are linked by Clerk issuer and user ID.

## Host a synthetic-data demo

Use the local launcher for the on-device demonstration. In the hosted demo, Vercel forwards API requests to Render, where the camera frames and documents are processed in memory. Use synthetic identity documents. The optional Qwen service is part of the local setup.

1. Push the source to GitHub. In Render, create a Web Service from the same repo. Pick **Docker**, leave Root Directory blank, use `./Dockerfile`, leave the Docker Command blank, and set the health-check path to `/api/health/`.
2. In Vercel, import the repo with Root Directory `frontend` and framework **Vite**. The repository sets `npm ci`, `npm run build`, and output directory `build`.
3. In Vercel, set `REALKYC_RENDER_URL` to the Render HTTPS service URL. In Render, set `REALKYC_FRONTEND_ORIGIN` to the stable Vercel HTTPS URL. Enter only the scheme and hostname in both values. Deploy the latest commit on both platforms after saving the values.
4. Open `/api/health/` on the Vercel URL and wait for `"status":"ok"`. Then open `/local-register`, create a demo account, and select **Run sample audit**. Use the camera and a synthetic ID to test the full verification path separately.

For hosted Clerk sign-in, set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` on both services and `CLERK_SECRET_KEY` on Render only. Use the configured frontend origin and set up the matching Clerk instance and OAuth providers. The two deployment URLs are enough for built-in account registration and sign-in.

Render Free idles and uses ephemeral storage. Restarting or idling can erase demo accounts, workflows, and signed audits. For retention, attach a persistent disk and set `REALKYC_DATA_DIR` to a writable directory under the mount.

## Present the project

1. Create a Clerk account or use [offline registration](http://127.0.0.1:8000/local-register) and open the dashboard.
2. Choose **Run sample audit** to exercise the audit and signing flow using labeled synthetic evidence.
3. Choose **New verification** for the live path. Agree to local processing, use even lighting and blink within five seconds of the camera prompt. Upload a clear sample ID image. For Aadhaar, use a close, sharp image of the front so the name and document number can be read. The parser accepts JPEG, PNG and WebP images up to 5.5 MB. For a synthetic PAN example, put `Name: SAMPLE TESTER`, `DOB: 01/02/1990` and `ABCDE1234F` on separate lines in an image.
4. Run the audit, inspect the checks and download the JSON record. Use **Verify audit chain** on the audit log to check stored signatures.
5. Open **Verification console** to try selfie comparison, fuzzy name matching, PAN format, Aadhaar number masking, consent-based location or signed Aadhaar XML.
6. Open **Workflow studio** and drag the two capture stages or use the move buttons. Set the OCR threshold and optional evidence rules. Test a synthetic scenario, save, then start a new verification. In-progress sessions retain the policy revision they started with.

## Provider configuration

- Aadhaar offline signature validation uses extracted XML and an operator-configured trusted UIDAI certificate. Put the signing certificate at `.realkyc/identity-models/uidai.cer` or set `REALKYC_UIDAI_CERT` in `.env` to its absolute path. The tool validates the signature using the pinned certificate and displays only the masked reference. [UIDAI offline e-KYC documentation](https://uidai.gov.in/en/aadhaar-online-services)
- The optional Digio PAN registry check uses the provider's Fetch ID Card details API. Set `DIGIO_CLIENT_ID`, `DIGIO_CLIENT_SECRET` and `DIGIO_ENV=sandbox` in `.env`, then restart and use the Provider checks tab. Use sandbox test identifiers for testing. The user's explicit consent enables the outbound PAN lookup. Local video frames, document images and face vectors stay on-device. [Digio ID proof API](https://documentation.digio.in/digikyc/id_proof/api_integration/)
- DigiLocker, CKYC/KRA, live banking, VPN reputation and online AUA/KUA need authorized provider access. The console shows these dependencies. [DigiLocker integration guide](https://documentation.digio.in/digikyc/digilocker/integration_guide/) · [Digio KRA access requirements](https://documentation.digio.in/digikyc/kra/api_integration/)

## How processing works

- MediaPipe detects the face and tracks an open–closed–open blink locally. OpenCV measures local binary pattern entropy and spatial frequencies. The separate face comparison tool uses locally installed YuNet and SFace weights to report cosine similarity for reviewer use. [MediaPipe Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Python) · [OpenCV face recognition guide](https://legacy-docs.opencv.org/4.x/d0/dd4/tutorial_dnn_face.html)
- RapidOCR uses bundled ONNX models to read document text. Regular expressions extract document-specific fields. The interface masks the document number, and the saved audit contains only field-presence flags, document type and confidence.
- Qwen2.5 receives anonymous scores and flags through the loopback-only model server and suggests a review priority. Local policy determines the verdict. The UI shows local policy rules when model inference is unavailable.
- SQLite stores account data, revocable sessions and audit records under `.realkyc/`. Passwords use scrypt. Audits use application-level append-only storage, HMAC signatures and a chained previous-record signature. Keep the signing key private and back it up with the database. A party that controls both files, or can roll both back, can defeat this local integrity model.

Camera frames, document images, raw OCR text, names read from the document, and ID numbers are excluded from the stored audit. The device should use an encrypted disk if capturing any real data.

## Scope

The working demo produces **Needs review** or **Insufficient evidence**. The camera logic is an uncalibrated presentation screening prototype. Accuracy against print, replay, masks and deepfakes has yet to be established. Face-to-document ownership and document authenticity require manual verification. This repository has not been certified for regulated onboarding or audited for Internet-facing deployment.

[ParkKaro project reference](https://github.com/akhandpratap7032-hash/ParkKaro) · [Gestalter visual reference](https://www.gestalter.online/)

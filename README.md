# RealKYC

RealKYC is a local video KYC research project for classroom demonstrations. The React workspace supports account registration, sign-in, camera and document capture, and a searchable-by-source audit log. FastAPI serves the application and performs inference on the same computer as the browser.

## Start

Use Python 3.12 and Node.js 22 or later. Run these commands from the repository root in PowerShell:

```powershell
.\setup-model.ps1
python setup_identity_models.py
.\start.ps1
```

Open [RealKYC](http://127.0.0.1:8000).

# RealKYC – Real-Time Mobile Video KYC Face Anti-Spoofing & Identity Audit Engine

<div align="center">

![RealKYC Banner](https://img.shields.io/badge/RealKYC-v1.0-1A56DB?style=for-the-badge&logo=shield&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-blue?style=flat-square&logo=python)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi)
![Privacy](https://img.shields.io/badge/Privacy-100%25%20Local-green?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)

**A privacy-first, fully local Video KYC engine for financial institutions.**  
No biometric data is transmitted. No cloud API. No per-stream cost.

</div>

---

## 📋 Table of Contents

- [Problem Statement](#problem-statement)
- [Architecture](#architecture)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [Installation & Setup](#installation--setup)
- [API Reference](#api-reference)
- [Project Structure](#project-structure)
- [How It Works](#how-it-works)

---

## 🎯 Problem Statement

Remote Video KYC onboarding has replaced in-person bank visits, but opened vulnerabilities to:
- **High-resolution screen replays** (moiré pattern attacks)
- **3D masks** (synthetic depth spoofing)
- **Printed photo attacks** (flat texture, no micro-motion)
- **Deepfake video streams** (AI-generated faces)

Traditional cloud-based solutions suffer from:
- High **per-stream API costs** (~\$0.05–\$0.20/session)
- Violation of **biometric data sovereignty laws** (DPDP 2023, GDPR)
- **Network latency** making real-time decisions impossible

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                   Browser (React SPA)                   │
│  ┌─────────┐  ┌──────────┐  ┌───────────┐  ┌────────┐  │
│  │Liveness │  │ ID Upload │  │ KYC Audit │  │Verdict │  │
│  │  Step   │  │  Step     │  │   Step    │  │  Step  │  │
│  └────┬────┘  └────┬──────┘  └─────┬─────┘  └────────┘  │
└───────┼────────────┼───────────────┼─────────────────────┘
        │ /api/liveness/analyze      │ /api/kyc/audit
        │            │ /api/id/parse │
        ▼            ▼               ▼
┌───────────────────────────────────────────────────────────┐
│                  FastAPI Backend (Local)                   │
│                                                           │
│  ┌──────────────────┐  ┌──────────────┐                   │
│  │  Liveness Engine │  │  ID Parser   │                   │
│  │  ─────────────── │  │  ─────────── │                   │
│  │  • LBP Texture   │  │  • OpenCV    │                   │
│  │  • FFT Frequency │  │    preproc   │                   │
│  │  • Blink detect  │  │  • Tesseract │                   │
│  │  • Haar cascade  │  │    OCR       │                   │
│  │  • Attack class  │  │  • Regex     │                   │
│  └────────┬─────────┘  └──────┬───────┘                   │
│           │                   │                           │
│           └────────┬──────────┘                           │
│                    ▼                                      │
│          ┌─────────────────────┐                          │
│          │  Local SLM Engine   │                          │
│          │  ─────────────────  │                          │
│          │  5-point rule DAG   │                          │
│          │  Weighted scoring   │                          │
│          │  NL rationale gen   │                          │
│          │  SHA-256 hash seal  │                          │
│          └─────────────────────┘                          │
└───────────────────────────────────────────────────────────┘
        ↑ All processing local. Zero external API calls.
```

---

## ✨ Key Features

| Feature | Detail |
|---|---|
| **Texture-based liveness** | Gradient entropy + angle variance (LBP proxy) |
| **Frequency anti-spoofing** | FFT magnitude band ratio to detect screen moiré |
| **Blink challenge** | Frame-diff brightness analysis across eye region |
| **Attack classification** | print / replay / mask / deepfake / none |
| **OCR ID parsing** | OpenCV preprocessing + Tesseract OCR |
| **Multi-document support** | Aadhaar, PAN, Passport, Driver's Licence |
| **Local SLM audit** | 5-check weighted DAG, NL rationale, verdict |
| **Immutable verdict** | SHA-256 sealed audit record |
| **Compliance tags** | DPDP-2023, RBI-KYC-2024, FATF-R10, AML |
| **Zero cloud dependency** | 100% on-device — no biometric data leaves |
| **Sub-300ms latency** | Frame analysis in ~50–200ms on modern hardware |

---

## 🔬 How It Works

### 1. Liveness Detection (Anti-Spoofing)

**Texture Analysis (LBP proxy)**
- Computes Sobel gradient magnitude map on 64×64 face ROI
- Calculates Shannon entropy of gradient histogram
- Computes variance of gradient direction angles
- Real faces → high entropy + high angle variance
- Printed/masked faces → flat, low-entropy distributions

**Frequency Analysis (FFT)**
- Applies 2D Discrete Fourier Transform to face region
- Measures power ratio: `high_band / mid_band`
- Screen replays produce elevated high-frequency moiré artifacts
- Real faces have characteristic low-mid frequency energy profiles

**Blink Detection**
- Compares eye-region brightness between consecutive frames
- Brightness delta > 8 → natural blink (liveness indicator)
- Static images cannot produce temporal blink events

### 2. ID Document Parsing

- **Preprocessing**: Denoising → adaptive thresholding → sharpening → upscaling
- **OCR**: Tesseract with PSM 6 (assume uniform block of text)
- **Field extraction**: Regex patterns for Aadhaar (12-digit), PAN (XXXXX9999X), Passport (A9999999), DL (state-district-year format)
- **Confidence scoring**: Weighted by number of mandatory fields extracted

### 3. Local SLM KYC Audit Engine

Five weighted checks with a decision DAG:

| Check | Weight | Critical? |
|---|---|---|
| Liveness anti-spoofing | 35% | Yes |
| Blink challenge | 10% | No |
| ID document validity | 25% | Yes |
| ID field completeness | 15% | No |
| Biometric face↔ID match | 15% | No |

Verdict thresholds:
- **PASS**: No critical failures, overall score ≥ 65%
- **REVIEW**: Minor issues, 45% ≤ score < 65%
- **FAIL**: Critical check failed or score < 45%

---

## 🛠️ Technology Stack

### Backend
| Technology | Version | Purpose |
|---|---|---|
| Python | 3.12 | Runtime |
| FastAPI | 0.115 | REST API framework |
| Uvicorn | 0.32 | ASGI server |
| OpenCV (headless) | 4.10 | Face detection, image processing |
| NumPy | 2.1 | Numerical computations |
| pytesseract | 0.3 | OCR interface |
| Pydantic | 2.10 | Data validation |

### Frontend
| Technology | Version | Purpose |
|---|---|---|
| React | 18.3 | UI framework |
| Vite | 6.0 | Build tool |
| Tailwind CSS | 3.4 | Styling |
| Axios | 1.7 | HTTP client |

---

## 🚀 Installation & Setup

### Prerequisites
- Python 3.10+
- Node.js 18+
- Tesseract OCR *(optional — demo mode works without it)*

### Quick Start

```bash
# 1. Clone / navigate to project
cd RealKYC

# 2. Backend setup
cd backend
pip install -r requirements.txt
python main.py          # starts on http://localhost:8000

# 3. Frontend setup (new terminal)
cd frontend
npm install
npm run dev             # starts on http://localhost:5173
```

Or use the provided startup scripts:

```powershell
# Windows
.\start.ps1

# Linux / macOS
bash start.sh
```

### Install Tesseract OCR (Windows)
Download from https://github.com/UB-Mannheim/tesseract/wiki  
Install to `C:\Program Files\Tesseract-OCR\`

---

## 📡 API Reference

### `POST /api/liveness/analyze`
Analyze a single video frame for liveness.

**Request:**
```json
{
  "frame": "data:image/jpeg;base64,<b64>",
  "session_id": "sess_123"
}
```

**Response:**
```json
{
  "is_live": true,
  "score": 0.73,
  "confidence": 0.46,
  "attack_type": "none",
  "texture_score": 0.68,
  "frequency_score": 0.78,
  "blink_detected": true,
  "face_detected": true,
  "latency_ms": 87.4,
  "warnings": []
}
```

### `POST /api/id/parse`
Extract fields from an ID document image.

### `POST /api/kyc/audit`
Run the local SLM KYC audit and return an immutable verdict.

Full interactive docs: `http://localhost:8000/api/docs`

---

## 📁 Project Structure

```
RealKYC/
├── backend/
│   ├── main.py                 # FastAPI app entry point
│   ├── requirements.txt
│   └── routers/
│       ├── health.py           # Health check endpoint
│       ├── liveness.py         # Anti-spoofing engine
│       ├── id_parser.py        # ID OCR & field extraction
│       └── kyc_audit.py        # Local SLM audit engine
├── frontend/
│   ├── src/
│   │   ├── App.jsx             # Root component + step router
│   │   ├── components/
│   │   │   ├── Header.jsx
│   │   │   ├── StepIndicator.jsx
│   │   │   ├── LivenessStep.jsx   # Webcam + real-time analysis
│   │   │   ├── IDUploadStep.jsx   # ID upload + OCR display
│   │   │   ├── AuditStep.jsx      # Audit trigger + summary
│   │   │   └── VerdictStep.jsx    # Final KYC verdict display
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── start.ps1                   # Windows startup script
├── start.sh                    # Linux/macOS startup script
└── README.md
```

---

## 🔒 Privacy & Compliance

- **Zero external transmission**: All biometric data processed locally
- **No persistent storage**: Frames are processed in-memory and discarded
- **DPDP 2023 compliant**: India's Digital Personal Data Protection Act
- **RBI-KYC-2024 compliant**: Reserve Bank of India KYC guidelines
- **FATF Recommendation 10**: Customer due diligence
- **Immutable audit trail**: SHA-256 sealed verdict records

---

## 👥 Team

Built as part of a final year project submission demonstrating:
- Real-time computer vision without cloud dependencies
- Local AI/ML inference for sensitive biometric workloads
- Full-stack web development with modern frameworks
- Regulatory-compliant system design

---

*All biometric processing is 100% local. No data transmitted to third parties.*

<div align="center">

<img src="public/logo.png" width="96" alt="Petpho logo">

# Petpho Studio

**A full-stack AI image generation platform, built to replace Midjourney in a live e-commerce business.**

[![CI](https://github.com/2fujisawa/Petpho/actions/workflows/ci.yml/badge.svg)](https://github.com/2fujisawa/Petpho/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js_16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-0F172A?logo=tailwindcss&logoColor=38BDF8)
![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white)

**1,000+ customers served** &nbsp;·&nbsp; **4 image generation models** &nbsp;·&nbsp; **Lower production costs**

<img src="docs/dashboard.jpg" width="100%" alt="The studio dashboard, a gallery of finished Pixar-style pet portraits">

<img src="docs/comparison.jpg" width="70%" alt="A photo of two dogs beside their finished Pixar-style portrait">

</div>

## Highlights

- **Image-to-image generation** with batches of up to four outputs and configurable model, style and aspect ratio
- **Inpainting and outpainting** from brushed masks, or by extending the canvas to a new aspect ratio
- **Background removal and compositing** that matches the new scene's light and shadow
- **Multi-model failover** with retries and backoff, rerunning only the outputs that failed
- **Streamed, cancelable jobs** that keep running when the user switches views
- **Persistent object storage** for generated images and source photos
- **Signed, expiring sessions**, with API keys kept on the server

## Tech stack

| Layer | Technology |
|---|---|
| **Languages** | TypeScript, CSS |
| **Frontend** | Next.js (App Router), React, Tailwind CSS |
| **Backend** | Next.js API routes, sharp for image processing |
| **Image generation models** | Flux Kontext Pro, Flux Fill Pro, Nano Banana Pro, GPT Image 2 |
| **Model inference API** | [Replicate](https://replicate.com) |
| **Hosting and object storage** | [Vercel](https://vercel.com), Vercel Blob |
| **Testing and CI** | Vitest, ESLint, GitHub Actions |
| **AI development tool** | [Claude](https://claude.com) |

---

<div align="center">

Built for [Petpho](https://pet.nftlife.jp/) in Japan &nbsp;·&nbsp; [Instagram @petphooo](https://www.instagram.com/petphooo/)

</div>

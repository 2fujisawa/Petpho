<div align="center">

# Petpho Studio

A full-stack AI image generation platform that replaced Midjourney for a pet portrait business,<br>lowering production costs and serving 1,000+ customers.

<sub>Claude Code assisted</sub>

<img src="docs/dashboard.jpg" width="49%" alt="The studio dashboard, a gallery of finished Pixar-style pet portraits">
<img src="docs/comparison.jpg" width="49%" alt="A photo of two dogs beside their finished Pixar-style portrait">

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

---

<div align="center">

Built for [Petpho](https://pet.nftlife.jp/) in Japan &nbsp;·&nbsp; [Instagram @petphooo](https://www.instagram.com/petphooo/)

</div>

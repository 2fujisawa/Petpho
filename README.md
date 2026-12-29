# Petpho Studio

An AI image studio that turns photos of people's pets into Pixar-style portraits.

I built it for [Petpho](https://pet.nftlife.jp/), a Japanese pet portrait business. Customers order on Petpho's website, and the team uses this tool to create their portraits. **So far, it has been used for orders from more than 1,000 customers.**

## The goal

I wanted to take today's AI tools and make something useful in real life: something that makes people happy. For a pet owner, that's seeing their own dog or cat as a character from an animated movie.

## What it does

![A photo of two dogs beside the finished Pixar-style portrait of them](docs/comparison.jpg)

- Turns a pet photo into a Pixar-style portrait
- Places the pet in a new scene, like a castle, a beach or a tea party
- Touches up any part of a portrait
- Keeps every portrait and original photo in one gallery

![The studio with a photo of two dogs ready to be turned into a portrait](docs/studio.jpg)

The studio is private and only open to Petpho's team.

![The login page, with the headline "Turn your pet into Pixar-style art"](docs/login.jpg)

## Built with

| | |
|---|---|
| **Languages** | TypeScript, CSS |
| **Frameworks** | Next.js, React, Tailwind CSS |
| **AI models** | Flux Kontext Pro and Flux Fill Pro (Black Forest Labs), Nano Banana Pro (Google), GPT Image 2 (OpenAI) |
| **AI connection** | [Replicate](https://replicate.com), one API for all the models |
| **Hosting and image storage** | [Vercel](https://vercel.com) and Vercel Blob |

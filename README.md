# Matrix Home Solutions — Interactive Website & Ingage Presentation

A complete, standalone responsive website (`index.html`) and interactive 36-slide presentation (`presentation.html`) built from the **Matrix Home Solutions / Matrix Basement Systems** Ingage presentation (`NEW Basement Presentation`, `M7g5Brc`).

## Features
- **Standalone Website (`index.html`)**:
  - Hero overview with intro video & **10 Key Planning Questions** modal
  - **Avoiding Bad Contractors** section (Startling Industry Facts, Home Improvement Waltz, Mike Holmes advice, Big Box Store comparison, and 5 Things to Consider)
  - **About Matrix Home Solutions** (Ranked #35 nationally, 15+ years, 5 Virtual Showroom Tours, and Marine Corps League Tri-County Leathernecks Veteran Remodeling Program)
  - **Verified Customer Reviews & Video Testimonials** (Featured review video + 6 homeowner story modals + 6 written review snapshots)
  - **Cost vs. Value** breakdown cards & lightbox viewer
  - **Our 5-Step Process** + downloadable **Engineering & Permits Sample Blueprint (`media/MBS_SampleProject.pdf`)**
  - **Interactive All-In-One Basement Components Explorer** (Before/After cutaway slider + 9 interactive component pins)
  - **The Basement Environment & Matrix Forever Wall™ System** (Interactive 3-Step Forever Wall installation switcher + assembly video + Purple Board Dust Tech breakdown)
  - **Premier Project Portfolio** (11 specialty category filter tabs + 12 featured multi-photo project walkthrough carousels)
- **Interactive Slide Presentation (`presentation.html`)**:
  - Pixel-accurate 1024×768 slide deck across all 12 active sections (36 slides, 55 popups, 88 carousels)
  - Story Bar section navigation, `Pages` thumbnail drawer, `Present` fullscreen mode, interactive before/after compare sliders, and `Website View` switcher

## Local Development
```bash
python3 -m http.server 8080
```
- Website View: `http://localhost:8080/`
- Slide Presentation View: `http://localhost:8080/presentation.html`

## Deploy to Google Cloud Run (`kw-landing-page`)
```bash
gcloud run deploy matrix-ingage-website \
  --source . \
  --project kw-landing-page \
  --region us-west1 \
  --allow-unauthenticated
```

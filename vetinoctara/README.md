# Vetinóctara

**Vetinóctara** is the 3D bovine anatomy viewer developed within the **Octo VetinLab** project by **Octo Studios**.

The prototype provides an interactive anatomical viewer with four model categories:

- Skeletal system
- Muscular system
- Visceral system
- Integumentary system

## Features

- Three.js-based real-time 3D rendering
- GLB model loading through GLTFLoader
- Orbit controls for rotation and zoom
- Mesh selection through raycasting
- Keyboard-accessible structure selector
- Contextual information panel
- Responsive interface

## Run locally

Serve this directory through a local HTTP server. For example:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in a browser with WebGL support.

Opening `index.html` directly through `file://` may prevent module and model loading.

## Model credits

The 3D models are attributed in the application to Vet Atlas / Ketbome. Review `ASSET_LICENSES.md` and the original source terms before redistribution, scientific publication, or commercial use.

## Project status

Functional prototype preparation. Successful syntax checks do not replace browser-based verification of WebGL rendering, model loading, selection, and responsive behavior.

---

© Octo Studios 2026

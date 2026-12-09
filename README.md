# KnowSpace — App Personal de Estudio (PWA)

App personal de estudio instalable (PWA) para **Android, iPhone/iPad y Windows/Mac**, con soporte sin conexión y **actualizaciones automáticas vía GitHub Actions + GitHub Pages**.

## Instalar como App en tus dispositivos

Una vez publicada en `https://TU-USUARIO.github.io/knowspace/`:
- **Android (Chrome/Edge):** toca **📲 Instalar App** arriba (o menú `⋮` → *Instalar aplicación*).
- **iPhone / iPad (Safari):** toca **Compartir (⬆️)** → **Añadir a pantalla de inicio**.
- **Windows / Mac (Chrome/Edge):** clic en **📲 Instalar App** (o el ícono `⊕` en la barra de direcciones).

## Subida y actualizaciones automáticas a GitHub

Este proyecto incluye **`.github/workflows/deploy-pages.yml`**, que cada vez que subes cambios a `main` actualiza automáticamente el Service Worker y publica la nueva versión en GitHub Pages (~30 segundos).

### Opción 1 (Visual, sin comandos): GitHub Desktop
1. Instala [GitHub Desktop](https://desktop.github.com) e inicia sesión con tu cuenta de GitHub.
2. Haz clic en **File → Add Local Repository** y elige esta carpeta (`knowspace`).
3. Pulsa **Publish repository** (marca público para GitHub Pages gratis).
4. En GitHub entra a **Settings → Pages → Build and deployment → Source** y selecciona **GitHub Actions**.
5. Cada vez que haya cambios, abre GitHub Desktop → **Commit to main → Push origin** y la app se actualiza sola en todos tus dispositivos.

### Opción 2 (100% Automática): Scripts incluidos + Git
1. Instala [Git for Windows](https://git-scm.com/download/win).
2. Crea un repositorio vacío en GitHub (ej. `knowspace`, público) y activa **Settings → Pages → Source: GitHub Actions**.
3. Haz doble clic en **`subir-actualizacion.bat`** la primera vez y pega la URL de tu repo (`https://github.com/TU-USUARIO/knowspace.git`).
4. A partir de ahí:
   - Haz doble clic en **`subir-actualizacion.bat`** para subir cambios en 1 clic, **o**
   - Deja abierto **`activar-autosubida.bat`** para que **cualquier cambio que se guarde en la carpeta se suba automáticamente a GitHub** sin tocar nada.

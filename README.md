# scoreHound

Resumen deportivo de cada mañana: LaLiga, Premier, Championship, Champions, NFL y NBA.

## Arrancar con Claude Code

Necesitas Node.js 18.19 o superior (Angular 20 pide Node 20+, así que mejor Node 22).

1. **Instala Claude Code**
   - macOS / Linux / WSL: `curl -fsSL https://claude.ai/install.sh | bash`
   - Windows PowerShell: `irm https://claude.ai/install.ps1 | iex`
   - Comprueba con `claude --version`.

2. **Crea el repo**
   ```bash
   cd scoreHound
   git init && git add . && git commit -m "Kit inicial de scoreHound"
   gh repo create Jmeza7/scoreHound --private --source=. --push
   ```

3. **Instala Impeccable en el proyecto**
   ```bash
   npx impeccable install
   ```
   Elige Claude Code, instalación de proyecto, y acepta el hook de diseño.
   (Alternativa desde dentro de Claude Code: `/plugin marketplace add pbakaus/impeccable`, luego `/plugin` → Discover → Impeccable.)
   Si no quieres que mande estadísticas anónimas: `npx impeccable telemetry off`.

4. **Abre Claude Code**
   ```bash
   claude
   ```
   Escribe `/impeccable` para comprobar que aparece el menú.

5. **Sigue `docs/KICKOFF.md`**, paso a paso.

Para actualizar Impeccable más adelante: `npx impeccable update`.

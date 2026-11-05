# scoreHound

Resumen deportivo de cada mañana: LaLiga, Premier, Championship, Champions, NFL y NBA.

## Arrancar con Claude Code

Necesitas Node.js 22 o superior (Angular 20 lo pide).

1. **Instala Claude Code**
   - macOS / Linux / WSL: `curl -fsSL https://claude.ai/install.sh | bash`
   - Windows PowerShell: `irm https://claude.ai/install.ps1 | iex`
   - Comprueba con `claude --version`.

2. **Clona el repo**
   ```bash
   gh repo clone Jmeza7/scoreHound
   cd scoreHound
   ```

3. **Skill de diseño: Hallmark** ([nutlope/hallmark](https://github.com/nutlope/hallmark), MIT)
   Ya viene dentro del repo en `.claude/skills/hallmark`, con su hook de revisión en `.claude/settings.json`. No hay que instalar nada.
   Para las comprobaciones en navegador (`sloplint --render`) hace falta además `puppeteer-core` y Chrome o Edge.

4. **Abre Claude Code** en la carpeta y escribe `/hallmark` para comprobar que aparece.

5. **Sigue `docs/KICKOFF.md`**, paso a paso.

Para actualizar Hallmark: vuelve a copiar `skills/hallmark` del repo original sobre `.claude/skills/hallmark` (la versión instalada está en `.claude/skills/hallmark/.source`).

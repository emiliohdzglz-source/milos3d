#!/bin/zsh
# MILO'S 3D — instala el laminador de la casa en esta Mac (una sola vez).
#   zsh taller/instalar-laminador.sh
# Te pide la CLAVE DEL TALLER (la misma que pusiste en el servicio como
# TALLER_CLAVE y en el panel → Ajustes → Taller). No se ve al teclearla,
# se guarda solo en esta Mac (permiso 600) y nunca se sube a ningún lado.
set -e
AQUI="${0:A:h}"
APOYO="$HOME/Library/Application Support/MILOS3D"
CONF="$APOYO/laminador.json"
PLIST="$HOME/Library/LaunchAgents/com.milos3d.laminador.plist"
NODE="$(command -v node || true)"
ORCA="/Applications/Snapmaker Orca.app/Contents/MacOS/Snapmaker_Orca"

[[ -x "$NODE" ]] || { echo "Falta Node (brew install node)"; exit 1; }
[[ -x "$ORCA" ]] || { echo "Falta Snapmaker Orca en /Applications"; exit 1; }
mkdir -p "$APOYO" "$HOME/Library/Logs"

if [[ ! -s "$CONF" || "$1" == "--clave" ]]; then
  print -n "Clave del taller: "
  read -rs CLAVE; echo
  [[ -n "$CLAVE" ]] || { echo "Sin clave no hay laminador."; exit 1; }
  umask 077
  CLAVE="$CLAVE" "$NODE" -e 'require("fs").writeFileSync(process.argv[1], JSON.stringify({ clave: process.env.CLAVE }, null, 1))' "$CONF"
  chmod 600 "$CONF"
  unset CLAVE
fi

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.milos3d.laminador</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$AQUI/laminador.js</string></array>
  <key>WorkingDirectory</key><string>$AQUI</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>ProcessType</key><string>Background</string>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/milos3d-laminador.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/milos3d-laminador.log</string>
</dict></plist>
EOF

launchctl bootout "gui/$(id -u)/com.milos3d.laminador" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "✅ Laminador encendido. Arranca solo cada vez que prendes la Mac."
echo "   Bitácora: ~/Library/Logs/milos3d-laminador.log"
echo "   Para apagarlo: launchctl bootout gui/\$(id -u)/com.milos3d.laminador"

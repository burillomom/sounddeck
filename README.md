# Sounddeck

Aplicativo desktop leve e sem necessidade de login para controlar fones Soundcore no Linux via Bluetooth RFCOMM (BlueZ) e PipeWire.

## Fones suportados

- **soundcore Liberty 4 NC** (`A3947`)
- **Soundcore Life Q30** (`A3028` / `A3028CC`)

## Recursos

- **Sem conta / sem telemetria**: comunicação direta via BlueZ (`zbus` + perfil SPP/RFCOMM) e perfis locais salvos em `~/.config/sounddeck/custom_eq.json`.
- **AutoEQ offline com alvo JM-1**: curvas pré-calculadas para **JM-1 (New Meta)** como alvo principal (e opção **Harman**), ajuste por descida de coordenadas direto nas 8 bandas de hardware (`100 Hz – 12.8 kHz`, `±6.0 dB`) e controle de intensidade (`0–100%`).
- **Presets nativos & personalizados**: os 22 presets oficiais da Soundcore em aba separada, além de criação/exclusão de perfis locais e curva spline interativa.
- **Som ambiente & controles**: Cancelamento de Ruído (manual, adaptativo, transporte e cenas do Q30), Transparência, redução de ruído do vento, remapeamento de toques e ajustes de hardware (LDAC, multiponto, desligamento automático, detecção de uso, etc.).
- **Telemetria PipeWire**: exibe codec ativo (`LDAC`, `AAC`, `SBC`), taxa de amostragem e botão rápido para definir o fone como saída padrão.

## Stack

- **Backend**: Rust + Tauri v2 + `zbus` + Tokio
- **Frontend**: React + TypeScript + Motion (`motion/react`) + Vite

## Desenvolvimento e build

```bash
npm install
npm run tauri dev
```

Para gerar o binário de release e rodar os testes do protocolo:

```bash
cd src-tauri && cargo test
cd .. && npm run tauri build -- --no-bundle
```

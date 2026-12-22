# Caravaneer 3 (nome provisório)

Jogo de navegador original sobre caravanas, comércio e sobrevivência no deserto.

## Tecnologias

- **TypeScript** + **Vite**
- **Phaser** para o mundo, cenas e combate (canvas)
- **React** para menus e interfaces por cima do canvas
- **Dados em JSON** em `src/data/`
- **Vitest** para testes
- Saves no navegador (`localStorage`)

## Rodando com Docker (recomendado)

Só precisa do [Docker Desktop](https://www.docker.com/products/docker-desktop/) instalado.

```bash
# Desenvolvimento, com recarga automática: http://localhost:5173
docker compose --profile dev up --build

# Versão final, como será publicada: http://localhost:8080
docker compose --profile prod up --build
```

## Rodando sem Docker

Precisa do Node.js 22 ou mais novo.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # roda os testes
npm run build    # gera a versão final em dist/
```

## Estrutura

```
src/
  main.tsx           ponto de entrada
  App.tsx            junta o canvas do Phaser e a camada de UI em React
  data/              dados do jogo em JSON (título, estado inicial, ...)
  game/
    createGame.ts    configuração do Phaser
    events.ts        ponte de eventos entre Phaser e React
    scenes/          cenas do Phaser (Boot, MainMenu, World, Camp)
    camp/            objetos e chão do acampamento da caravana
    items/           itens equipáveis, campos do corpo e regras de equipar
  save/              saves e configurações no localStorage
  ui/                componentes React (menu, opções, créditos, HUD)
tests/               testes do Vitest
public/sprites/       sprites usados pelo jogo (servidos na raiz do site)
assets/style-test/    testes de estilo do PixelLab (originais, sem edição)
```

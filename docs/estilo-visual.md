# Guia de estilo visual

Rascunho para aprovação. Vale para todo sprite, tile e ícone do jogo. Os assets do jogo são originais: nada de nomes, arte ou textos copiados de outros jogos.

## Clima

- Pós-apocalíptico no deserto: décadas depois do colapso, a civilização voltou a andar em caravanas.
- Tecnologia velha e remendada convive com animais de carga. Sucata, lona, couro, metal enferrujado, panos queimados de sol.
- Tom sóbrio e um pouco árido, mas não sombrio demais: o deserto é bonito, perigoso e cheio de comércio.
- Nada de neon, fantasia ou sci-fi limpo. Se parece novo, deve parecer consertado.

## Técnica

- **Pixel art detalhada**, com sombreado em 3 a 4 tons por material e contorno escuro seletivo (não preto puro: usar o tom mais escuro do próprio material).
- Sem anti-aliasing com o fundo (bordas duras, fundo transparente).
- Sem desfoque nem gradiente suave. Texturas por dithering leve, só em areia, pano e pedra.
- Escala inteira no jogo (2x ou 3x), com `pixelArt: true` no Phaser para não borrar.
- Luz sempre vindo de cima à esquerda; sombra projetada no chão para baixo à direita, semi-transparente.

## Ângulo e grade

- **Isométrico 2:1** (projeção dimétrica dos jogos de pixel art): para cada 2 pixels na horizontal, 1 na vertical.
- Tile de chão: losango de **64 x 32 px** (desenhado num quadro de 64 x 64 para caber relevo, pedras e arbustos).
- Câmera em visão "alta" (cerca de 30 graus), a mesma para personagens, animais e objetos.
- **8 direções** para personagens e animais (S, SO, O, NO, N, NE, L, SE).

## Tamanhos

| Tipo | Quadro do sprite | Altura visível aproximada |
| --- | --- | --- |
| Personagem humano | 64 x 64 px | 40 a 44 px |
| Camelo e animais grandes | 96 x 96 px | 56 a 64 px |
| Animais pequenos (cão, cabra) | 48 x 48 px | 20 a 28 px |
| Veículo | 128 x 128 px | 60 a 80 px |
| Tile de chão | 64 x 64 px (losango 64 x 32) | n/a |
| Ícone de item no inventário | 32 x 32 px | n/a |

O pé do personagem fica sempre no mesmo ponto do quadro (centro, a cerca de 8 px da borda de baixo). Esse ponto é a âncora no Phaser (`setOrigin(0.5, 0.875)`).

## Paleta

Paleta base, alinhada com as cores já usadas no menu. Cada material ganha 3 a 4 tons dentro destas famílias.

| Família | Tons (claro para escuro) | Uso |
| --- | --- | --- |
| Areia | `#f2d29b` `#d9a86c` `#b8643a` | chão, dunas |
| Terra queimada | `#8a4128` `#5e2a1c` `#2a1a14` | sombras, rochas, contorno |
| Céu e calor | `#ffd27a` `#f2914a` `#3b1d4a` | céu, sol, entardecer |
| Metal velho | `#a8a49a` `#6e6a62` `#3c3a36` | armas, peças, sucata |
| Ferrugem | `#c46a3a` `#8c3f22` | metal estragado, detalhes |
| Tecido desbotado | `#c9b48a` `#7d8a6a` `#4f5c55` | roupas, lonas, turbantes |
| Destaque raro | `#4fa3a5` `#2f6b6e` | água, tecnologia funcionando, itens raros |

Regras: o azul-esverdeado é raro e chama atenção (água, itens valiosos). Vermelho vivo só para perigo e sangue.

## Equipamento visível no personagem

Cada item equipado aparece no personagem. Para não precisar desenhar todas as combinações, os sprites são em **camadas**:

1. **Corpo base**: pessoa com roupa de baixo neutra, sem nada nas mãos.
2. **Armadura / roupa**: camada por cima do corpo.
3. **Capacete / chapéu**.
4. **Arma**: camada separada, na mão.

Todas as camadas têm o **mesmo tamanho de quadro, as mesmas 8 direções e o mesmo número de quadros por animação**, com o pé no mesmo ponto. No jogo, as camadas são desenhadas em ordem, uma sobre a outra, no mesmo lugar. Em direções em que a arma fica atrás do corpo (N, NE, NO), a ordem da arma muda para ficar por baixo.

## Animações mínimas

| Animação | Quadros | Direções |
| --- | --- | --- |
| Parado | 4 | 8 |
| Andando | 6 | 8 |
| Atacando | 6 | 8 |
| Morrendo | 6 | 4 |

## Ferramenta

Os assets são gerados no PixelLab e revisados à mão. Testes de estilo ficam em `assets/style-test/`. O token do PixelLab vem da variável de ambiente `PIXELLAB_API_TOKEN` e nunca entra no código.

## Resultado do teste de estilo (dezembro de 2026)

Arquivos em `assets/style-test/`, com prévias em `assets/style-test/previews/`.

- **Personagem base**: 64 x 64, 8 direções, vista "high top-down" do PixelLab. Proporção e detalhe bons para o estilo.
- **Camelo**: 96 x 96, 8 direções, com carga. Tem duas manchas redondas (roxa e azul) no corpo que precisam ser apagadas à mão ou regeneradas.
- **Andando**: 8 quadros, sul e leste. Leste ficou bom; sul quase não mexe as pernas e precisaria ser refeito.
- **Tile de areia**: losango de 64 x 32 com 10 px de espessura. Repetido fica uniforme demais; o mapa vai precisar de 3 ou 4 variações.
- **Armadura em camada**: gerada como "estado" do personagem e recortada pela diferença com o corpo base. Nas 8 direções paradas, encaixa bem (só sobram alguns pixels soltos para limpar).
- **Armadura na animação**: uma camada parada **não** acompanha a caminhada (o corpo se mexe e a armadura fica parada). Para que o equipamento apareça em todos os quadros, cada item precisa ser desenhado sobre cada quadro da animação.

### Equipamento visível: decisão

Usamos o sistema de equipamento do PixelLab (plano Tier 1). O personagem é criado como base "paperdoll" (careca, de roupa de baixo, descalço) e cada item é gerado num slot (cabeça, tronco, pernas, mãos, costas, etc.). O PixelLab desenha o item como camada separada em todas as direções e em todos os quadros das animações, alinhado pixel a pixel com o corpo.

Teste feito (em `assets/style-test/equipamento/`, prévias `equip_*`): armadura de sucata (slot `top`) e rifle de sucata com luvas (slot `hands`), aplicados na caminhada sul e leste. Empilhando `bare` + itens na ordem de `outfit.json`, as camadas acompanham o movimento em todos os quadros.

Custos observados: 6 gerações por item (todas as direções paradas) e 18 gerações para aplicar 2 itens em 2 direções de uma animação de 8 quadros. O plano Tier 1 dá 2000 gerações por mês.

Cuidados:
- Não existe slot de arma; a arma vai em `hands` junto com as luvas. Para trocar arma e luva separadamente, gerar a luva em `arms` ou `hands` e a arma como item próprio de `hands`, ou testar outra divisão.
- Alguns pixels soltos nas camadas precisam de limpeza.
- No jogo, cada camada é um sprite do Phaser na mesma posição, desenhado na ordem de `draw_order`.

### Caminhada do camelo (dezembro de 2026)

Gerada com a ação pronta `walking` do PixelLab (modo v3), só para leste: 8 quadros de 136 x 136, 3 gerações. Os originais estão em `assets/style-test/camelo-andando-leste/` (prévia `previews/camelo-andando-leste.gif`). As manchas azul e roxa continuam vindo do personagem base e foram apagadas por script nos quadros usados pelo jogo (`public/sprites/camelo/andando-leste/`). Vale regenerar o camelo base sem manchas antes de fazer as outras direções.

## Personagens modulares (dezembro de 2026)

Protótipo da criação de personagem e dos NPCs variados. Decisões: um corpo padrão forte, masculino e feminino; camisa, calça, calçado e chapéu com um só modelo (o conjunto inicial); a variação vem de cabelo, barba e cores.

- Corpos paperdoll de 64 x 64 (as animações saem em 84 x 84), gerados com `tools/01_corpos.py`.
- Animações `parado` e `andando` de 8 quadros, só em 5 direções (S, SE, L, NE, N). O jogo espelha SE, L e NE para SO, O e NO. Modo `pixminimax` do PixelLab: 1 geração por direção. Na caminhada para o sul as pernas quase não se mexem.
- Peças geradas como equipamento em cada corpo (`tools/03_itens.py`): 6 gerações por peça e cerca de 19 a 22 gerações para vestir uma animação de 5 direções com 3 peças.
- `tools/04_spritesheets.py` exporta tudo para `public/sprites/personagens/` (uma folha por camada e animação, linhas = direções) com um `manifest.json`.
- As cores de pele, cabelo e roupa são trocadas por código (`src/game/characters/recolor.ts`), sem gerar arte nova. A mesma função serve para sortear NPCs (`randomAppearance`).
- O cabelo "curto" masculino veio com barba por fazer. Para a barba ser uma escolha separada, o cabelo deve ser pedido "sem barba" e a barba gerada como item `hair` só com a barba.

Custo do protótipo: 220 gerações.

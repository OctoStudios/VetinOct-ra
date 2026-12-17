# Vetinóctara | Arquitetura 3D

## Objetivo

Visualizador interativo de anatomia bovina tridimensional, integrante do Octo VetinLab.

## Estrutura

- `index.html`: interface e pontos de montagem do visualizador.
- `styles/anatomy.css`: identidade visual e layout responsivo.
- `scripts/anatomy-3d.js`: inicialização Three.js, carregamento dos modelos, controles e seleção.
- `assets/3d/`: modelos anatômicos GLB.
- `vendor/three/`: biblioteca Three.js e complementos locais.
- `ASSET_LICENSES.md`: informações de atribuição e licenciamento.

## Sistemas disponíveis

| Chave | Sistema |
|---|---|
| `skeletal` | Esquelético |
| `muscular` | Muscular |
| `visceral` | Visceral |
| `integumentary` | Tegumentar |

## Interação

- OrbitControls: rotação e zoom.
- Raycaster: seleção de malhas por apontamento.
- Seletor HTML: navegação por teclado entre estruturas nomeadas.
- Painel lateral: informações contextuais sobre a estrutura selecionada.

## Execução local

Execute um servidor HTTP na pasta do projeto:

```bash
python -m http.server 8000
```

Acesse `http://localhost:8000`. O carregamento por `file://` pode bloquear módulos ES e modelos GLB.

## Limites conhecidos

A presença de um modelo 3D não comprova, por si só, que sua anatomia foi validada cientificamente ou que representa especificamente a raça Jersey. As fontes e os termos de uso devem ser conferidos antes de publicação científica ou uso comercial.

---

© Octo Studios 2026
